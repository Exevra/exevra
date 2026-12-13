"""Run the isolated Surefire discovery experiment with the original Pinot classes."""
import shutil, subprocess, sys, tempfile
from pathlib import Path
from urllib.request import urlopen

exe = str(Path(sys.argv[1]).resolve()) if len(sys.argv)>1 else 'exevra'
here = Path(__file__).resolve().parent
work = Path(tempfile.mkdtemp(prefix='pinot-probe-'))
print(work)
for phase,revision,expected in [
    ('before','cfd14629af2315f8aa9e035f5d180f39c1e53453',0),
    ('after','33d88e480ba7e05528e619c34e100b0dc3965db6',1),
    ('fixed','33d88e480ba7e05528e619c34e100b0dc3965db6',0)
]:
    shutil.copyfile(here/(phase+'.pom.xml'),work/'pom.xml')
    package='org/apache/pinot/spi/utils'
    directory=work/'src/test/java'/package
    directory.mkdir(parents=True,exist_ok=True)
    for item in ('ByteArrayTest','BytesUtils','ByteArray','FALFInterner'):
        source='test' if item=='ByteArrayTest' else 'main'
        url=f'https://raw.githubusercontent.com/apache/pinot/{revision}/pinot-spi/src/{source}/java/{package}/{item}.java'
        with urlopen(url,timeout=60) as response:
            (directory/(item+'.java')).write_bytes(response.read())
    if phase=='before':
        subprocess.run([exe,'init','--maven'],cwd=work,check=True)
    p=subprocess.run([exe,'check','--format','json'],cwd=work,capture_output=True,text=True)
    (work/(phase+'.json')).write_text(p.stdout)
    (work/(phase+'.mvn')).write_text(p.stderr)
    print(phase,p.returncode)
    assert 'BUILD SUCCESS' in p.stderr and p.returncode==expected, p.stderr[-1600:]
    if phase=='after': assert 'REPORT_MISSING' in p.stdout
