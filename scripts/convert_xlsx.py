import json, sys, hashlib, shutil, tempfile
from pathlib import Path
from collections import OrderedDict
from openpyxl import load_workbook
ROOT=Path(__file__).resolve().parents[1]
src=Path(sys.argv[1]) if len(sys.argv)>1 else ROOT/'input/parameter_extraction_v1.xlsx'
root=ROOT/'data'; root.mkdir(exist_ok=True)
if (root/'documents').exists() and '--replace' not in sys.argv:
    raise SystemExit('Import already exists. Back up your corrections first; use --replace to overwrite.')
def key(name): return hashlib.sha256(name.encode()).hexdigest()
def bbox(v):
    try:
        a=json.loads(v) if isinstance(v,str) else v
        return a if isinstance(a,list) and len(a)==4 and all(isinstance(x,(float,int)) for x in a) else None
    except (ValueError,TypeError): return None
with tempfile.TemporaryDirectory(dir=root) as tmp:
    dest=Path(tmp)/'documents'; dest.mkdir(); files=set(); handles=OrderedDict(); count=0
    def append(name,row):
        k=key(name)
        if k not in handles:
            if len(handles)>=32: handles.popitem(last=False)[1].close()
            handles[k]=(dest/(k+'.jsonl')).open('a',encoding='utf8')
        handles.move_to_end(k); handles[k].write(json.dumps(row,ensure_ascii=False,default=str)+'\n')
    wb=load_workbook(src,read_only=True,data_only=True)
    try:
        it=wb['Parameters'].iter_rows(values_only=True); headers=next(it)
        for n,values in enumerate(it,2):
            row=dict(zip(headers,values))
            if not row.get('File_Name') or not row.get('Parameter'): continue
            row['id']=str(n); row['Page_No']=int(row.get('Page_No') or 1)
            for field in ('Parameter_BBox','Value_BBox'): row[field]=bbox(row.get(field))
            for field in ('Section','Condition','Parameter','Value','Unit','Raw_Value','Tag_No','Verification_Status','Review_Flag'):
                row[field]=str(row[field]) if row.get(field) is not None else ''
            name=str(row['File_Name']); files.add(name); append(name,row); count+=1
    finally:
        wb.close()
        for h in handles.values(): h.close()
    (dest/'index.json').write_text(json.dumps(sorted(files),ensure_ascii=False),encoding='utf8')
    if (root/'documents').exists(): shutil.rmtree(root/'documents')
    shutil.move(str(dest),str(root/'documents'))
print(f'Imported {count:,} rows across {len(files):,} documents.')
