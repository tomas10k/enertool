# Reads the first sheet of an .xlsx and prints its rows as JSON (header row first).
# Run with `python3 -I` (isolated mode) so nothing from the working directory is imported.
import json
import sys

import openpyxl

wb = openpyxl.load_workbook(sys.argv[1], read_only=True, data_only=True)
ws = wb.worksheets[0]
rows = [[c for c in row] for row in ws.iter_rows(values_only=True) if any(c is not None for c in row)]
json.dump(rows, sys.stdout, default=str)
