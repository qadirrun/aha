# Standalone Parameter Verification

Independent local Next.js application. No USDP, Azure, SQL Server or OCR service required. Uses existing extracted coordinates and stores edits per document in local JSONL files.

## Windows PowerShell setup

Install Node.js 22 LTS (or a supported newer LTS) and Python 3.10+. Extract this ZIP, open the folder in VS Code, and run:

```powershell
npm install
npm run dev
```

Open http://localhost:3000. Sample extracted records are included; original PDFs are not included. The PDF viewer needs matching source files to display bounding boxes.

## Import your actual data

Copy `parameter_extraction_v1.xlsx` to `input/` and original PDFs to `public/datasheets/` (exact Excel File_Name including extension). Stop the dev server before importing.

```powershell
python -m pip install -r requirements.txt
python scripts/convert_xlsx.py input/parameter_extraction_v1.xlsx
npm run dev
```

The importer creates a per-document JSONL file plus an index in `data/documents/`. It does not modify Excel. Back up `data/documents/` before using `--replace` to re-import because that discards previous edits. The source workbook is not bundled; use your existing copy.

Select a document, then a parameter. Its page opens and its parameter/value are highlighted in blue/green. Edit and save. Use Verify all only after review. Coordinates and original raw values remain unchanged. Save before switching documents. The viewer assumes top-left PDF-point coordinates on unrotated pages; rotated/cropped documents require coordinate transformation.

The application listens on localhost by default and is intended for one local reviewer. No authentication or concurrent-edit conflict resolution is included. Do not expose it on a network without adding access control. PDFs are served as static files. No OCR is run. For a production database, replace the local API storage layer.

## Checks / production start

```powershell
npm run typecheck
npm run build
npm start
```

## Version 2 PDF fix
PDF.js is loaded as a native browser module from public/pdfjs, outside Webpack. npm install copies the matching renderer and worker. PDF pages are canvas-rendered; text selection and interactive PDF links are not included. Copy existing data/ and public/datasheets/ to this version to retain edits. Do not re-import unless needed.
