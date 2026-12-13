"""Compare the retained XML reports with a supplied Exevra binary."""
import sys,tempfile,json
from pathlib import Path
from collections import Counter
sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).resolve().parent/'historical'))
from reproduce import compare

out=Path(tempfile.mkdtemp(prefix="native-check-"))
print(out)
for project,expected in [('cetus',149),('cib',23)]:
    where=Path(__file__).resolve().parent/'native'/project
    work=out/project
    compare(work,where/'good.xml',where/'bad.xml')
    result=json.loads((work/'regression.json').read_text())
    lost={item['suite'] for item in result['findings'] if item['code']=='SUITE_DROP_EXCEEDED'}
    assert len(lost)==expected, (project,len(lost))
    if project=='cetus': assert all(s.startswith('apps/web/') for s in lost)
    for phase in ['control','regression']:
        filename=phase+'.json'
        left=json.loads((work/filename).read_text())
        right=json.loads((where/filename).read_text())
        def signature(r):
            return Counter((f['code'],f.get('suite'),f.get('baseExecuted'),f.get('headExecuted')) for f in r['findings'])
        assert left['outcome']==right['outcome'] and signature(left)==signature(right)
