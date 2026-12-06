import json, hashlib
from pathlib import Path
from datetime import datetime, timezone
root=Path(__file__).resolve().parents[1]/'data'/'documents'
files=json.loads((root/'index.json').read_text(encoding='utf-8-sig'))
result=[]
for file in dict.fromkeys(files):
    p=root/(hashlib.sha256(file.encode()).hexdigest()+'.jsonl')
    if not p.exists():
        raise FileNotFoundError(p)
    rows=[json.loads(line) for line in p.read_text(encoding='utf-8-sig').splitlines() if line.strip()]
    active=[r for r in rows if not r.get('Is_Deleted')]
    verified=sum(r.get('Verification_Status')=='Verified' for r in active)
    status='All verified' if active and verified==len(active) else 'In progress' if verified or any(r.get('Is_Manual') or r.get('Is_Deleted') for r in rows) else 'Not started'
    result.append(dict(file=file,parameters=len(active),verified=verified,pages=max([0]+[int(r.get('Page_No') or 0) for r in rows]),status=status,updated=datetime.fromtimestamp(p.stat().st_mtime,timezone.utc).isoformat()))
(root/'summaries.json').write_text(json.dumps(result,ensure_ascii=False),encoding='utf-8')
print(f'Created summaries for {len(result)} documents')
