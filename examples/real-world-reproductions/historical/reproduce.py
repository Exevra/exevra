"""Replay historical CI suite counts using Exevra 0.7.0. See README.md."""
import json, re, shutil, subprocess, sys, tempfile
from pathlib import Path
from xml.etree import ElementTree as ET
from collections import Counter

inputs = Path(__file__).resolve().parent
binary = str(Path(sys.argv[1]).resolve()) if len(sys.argv)>1 else 'exevra'
modules = {'cibseven-engine-plugin-spin','cibseven-engine-plugin-connect','cibseven-engine-spring-6','cibseven-example-invoice'}

def extract(project, path):
    suites = {}
    module = ''
    for line in path.open(errors='replace'):
        line = re.sub(r'\x1b\[[0-9;]*m','', line)
        if project=='cetus':
            if ' Test Files ' in line:
                break
            m = re.search(r'✓\s+(\S+)\s+(\S+)\s+\((\d+) tests?\)',line)
            if not m: continue
            name = m[1] + '/' + m[2]
            count, skipped = int(m[3]), 0
        else:
            m = re.search(r'--- surefire:\S+:test .* @ (\S+) ---',line)
            if m: module=m[1]
            if project=='cib' and module not in modules: continue
            if project=='pinot' and not re.search(r'\[lane-[ab]\]',line): continue
            m = re.search(r'Tests run: (\d+), Failures: 0, Errors: 0, Skipped: (\d+), Time elapsed: .*? -+ in (\S+)',line)
            if not m: continue
            name,count,skipped=m[3],int(m[1]),int(m[2])
        assert name not in suites, name
        suites[name] = [count,skipped]
    return suites

def xml(suites,path):
    root = ET.Element('testsuites')
    for name,(total,skips) in suites.items():
        node = ET.SubElement(root,'testsuite',name=name,tests=str(total),skipped=str(skips))
        # CI logs identify classes/files and counts, not individual test names.
        for i in range(total):
            case=ET.SubElement(node,'testcase',classname=name,name=f'ordinal-{i+1}')
            if i>=total-skips: ET.SubElement(case,'skipped')
    ET.ElementTree(root).write(path,encoding='utf-8')

def compare(folder,good,bad):
    folder.mkdir()
    def invoke(*args):
        result=subprocess.run([binary,*args],cwd=folder,capture_output=True,text=True)
        if args[0]!='init' and result.returncode not in (0,1): raise RuntimeError(result.stdout+result.stderr)
        return result
    shutil.copyfile(good,folder/'input.xml')
    init=invoke('init','--command','cp input.xml report.xml','--report','report.xml')
    (folder/'init.txt').write_text(init.stdout+init.stderr)
    if init.returncode:
        assert 'SUITE_BELOW_MINIMUM' in init.stderr, init.stderr
        config=folder/'.exevra.yml'
        empty=[s.get('name') for s in ET.parse(good).iter('testsuite') if s.get('tests')==s.get('skipped')]
        pattern='^('+'|'.join(map(re.escape,empty))+')$'
        config.write_text(config.read_text()+f"""  pattern_engine: re2
  protected_suites:
    - name: empty-in-reviewed-run
      match: '{pattern}'
      min_executed: 0
      max_drop_percent: 0
      identity: warn
      identity_details: counts
""")
    for phase,source in [('control',good),('regression',bad)]:
        shutil.copyfile(source,folder/'input.xml')
        run=invoke('check','--format','json')
        (folder/(phase+'.json')).write_text(run.stdout)
        data=json.loads(run.stdout)
        print(folder.name,phase,run.returncode,Counter(re.findall(r'"code":\s*"([^"]+)"',run.stdout)))
        assert run.returncode==(0 if phase=='control' else 1),run.stdout[:500]

if __name__=='__main__':
    out=Path(tempfile.mkdtemp(prefix='exevra-results-'))
    print(out)
    for project in ('pinot','cib','cetus'):
        files=[]
        for phase in ('good','bad'):
            name=project+'-'+phase
            source=inputs/(name+'.log')
            table=inputs/(name+'.json')
            suites=extract(project,source) if source.exists() else json.loads(table.read_text())
            (out/(name+'.json')).write_text(json.dumps(suites,indent=2,sort_keys=True)+'\n')
            print(name,len(suites),sum(a for a,b in suites.values()),sum(b for a,b in suites.values()))
            path=out/(name+'.xml')
            xml(suites,path)
            files.append(path)
        compare(out/project,*files)
