import os
import re
import uuid
import pandas as pd
from fastapi import APIRouter, UploadFile, File, HTTPException
from pydantic import BaseModel
from typing import Dict, Any, List

router = APIRouter(prefix="/upload", tags=["upload"])

UPLOAD_DIR = "storage/uploads"
os.makedirs(UPLOAD_DIR, exist_ok=True)


class ExtractRequest(BaseModel):
    file_url: str
    json_schema: Dict[str, Any]


@router.post("")
async def upload_file(file: UploadFile = File(...)):
    """Upload a file and return its URL/path."""
    try:
        file_ext = os.path.splitext(file.filename)[1]
        unique_filename = f"{uuid.uuid4()}{file_ext}"
        file_path = os.path.join(UPLOAD_DIR, unique_filename)
        
        with open(file_path, "wb") as f:
            content = await file.read()
            f.write(content)
            
        return {"file_url": file_path}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


def extract_metadata_from_text(text):
    """Extract real bank name and account number from text content."""
    bank_name = ""
    account_number = ""
    
    if not text:
        return bank_name, account_number
    
    # Bank name detection
    bank_patterns = [
        (r'(?:HDFC|hdfc)\s*(?:Bank|BANK)', 'HDFC Bank'),
        (r'(?:ICICI|icici)\s*(?:Bank|BANK)', 'ICICI Bank'),
        (r'(?:State\s*Bank\s*of\s*India|SBI|sbi)', 'State Bank of India'),
        (r'(?:Axis|AXIS)\s*(?:Bank|BANK)', 'Axis Bank'),
        (r'(?:Kotak|KOTAK)\s*(?:Mahindra)?\s*(?:Bank|BANK)', 'Kotak Mahindra Bank'),
        (r'(?:Punjab\s*National\s*Bank|PNB|pnb)', 'Punjab National Bank'),
        (r'(?:Bank\s*of\s*Baroda|BOB|bob)', 'Bank of Baroda'),
        (r'(?:Canara|CANARA)\s*(?:Bank|BANK)', 'Canara Bank'),
        (r'(?:Union\s*Bank|UBI)', 'Union Bank of India'),
        (r'(?:Indian\s*Bank|INDIAN\s*BANK)', 'Indian Bank'),
        (r'(?:IndusInd|INDUSIND)\s*(?:Bank|BANK)', 'IndusInd Bank'),
        (r'(?:Yes|YES)\s*(?:Bank|BANK)', 'Yes Bank'),
        (r'(?:Federal|FEDERAL)\s*(?:Bank|BANK)', 'Federal Bank'),
        (r'(?:IDBI|idbi)\s*(?:Bank|BANK)', 'IDBI Bank'),
        (r'(?:RBL|rbl)\s*(?:Bank|BANK)', 'RBL Bank'),
        (r'(?:South\s*Indian\s*Bank)', 'South Indian Bank'),
        (r'(?:Bandhan|BANDHAN)\s*(?:Bank|BANK)', 'Bandhan Bank'),
        (r'(?:City\s*Union\s*Bank)', 'City Union Bank'),
        (r'(?:DCB|dcb)\s*(?:Bank|BANK)', 'DCB Bank'),
        (r'(?:Karur\s*Vysya\s*Bank|KVB)', 'Karur Vysya Bank'),
    ]
    for pattern, name in bank_patterns:
        if re.search(pattern, text, re.IGNORECASE):
            bank_name = name
            break
    
    # Account number extraction
    acc_patterns = [
        r'(?:Account\s*(?:No|Number|#|Num)[\s.:]*\s*)(\d{8,18})',
        r'(?:A/C\s*(?:No|Number)?[\s.:]*\s*)(\d{8,18})',
        r'(?:Acct?\s*(?:No|Number)?[\s.:]*\s*)(\d{8,18})',
    ]
    for pattern in acc_patterns:
        m = re.search(pattern, text, re.IGNORECASE)
        if m:
            account_number = m.group(1)
            break
    
    return bank_name, account_number


@router.post("/extract")
async def extract_data(req: ExtractRequest):
    """Extract transactions from the uploaded file."""
    file_path = req.file_url
    if not os.path.exists(file_path):
        raise HTTPException(status_code=404, detail="File not found")
    
    file_ext = os.path.splitext(file_path)[1].lower()
    
    # Will be overridden by metadata extraction
    file_id = uuid.uuid4().hex[:6].upper()
    bank_name = ""
    account_number = ""
    transactions = []
    
    try:
        if file_ext in ['.csv', '.xlsx', '.xls', '.txt']:
            if file_ext == '.csv' or file_ext == '.txt':
                try:
                    df = pd.read_csv(file_path)
                except Exception:
                    df = pd.read_csv(file_path, sep='\t')
            else:
                try:
                    df = pd.read_excel(file_path)
                except ImportError:
                    raise HTTPException(
                        status_code=500,
                        detail="Excel dependencies missing locally. Please run: pip install openpyxl xlrd"
                    )
            
            # Try to extract bank name from file content
            raw_text = ' '.join([str(c) for c in df.columns]) + ' '
            for _, row in df.head(5).iterrows():
                raw_text += ' '.join([str(x) for x in row.values if pd.notna(x)]) + ' '
            bank_name, account_number = extract_metadata_from_text(raw_text)
                
            # Find the actual header row (bank statements often have metadata rows at top)
            header_idx = -1
            col_str = ' '.join([str(c).lower() for c in df.columns])
            if 'date' in col_str and ('description' in col_str or 'narration' in col_str or 'particulars' in col_str):
                header_idx = -1
            else:
                for i, row in df.head(20).iterrows():
                    row_str = ' '.join([str(x).lower() for x in row.values if pd.notna(x)])
                    if 'date' in row_str and ('description' in row_str or 'narration' in row_str or 'particulars' in row_str):
                        header_idx = i
                        break
            
            if header_idx >= 0:
                df.columns = df.iloc[header_idx].astype(str)
                df = df.iloc[header_idx+1:].reset_index(drop=True)
                
            # Column mapping (case insensitive)
            cols = {c.lower().strip(): c for c in df.columns}
            
            date_col = next((c for c in cols if 'date' in c), None)
            desc_col = next((c for c in cols if any(k in c for k in ['description', 'narration', 'particulars', 'remarks'])), None)
            debit_col = next((c for c in cols if any(k in c for k in ['debit', 'withdrawal', 'dr'])), None)
            credit_col = next((c for c in cols if any(k in c for k in ['credit', 'deposit', 'cr'])), None)
            balance_col = next((c for c in cols if 'balance' in c), None)
            amount_col = next((c for c in cols if 'amount' in c), None)
            ref_col = next((c for c in cols if any(k in c for k in ['reference', 'ref', 'chq', 'cheque'])), None)
            
            if not account_number:
                account_number = f"ACCT-{file_id}"
            if not bank_name:
                bank_name = f"Bank-{file_id}"
            
            def parse_float_cell(row, col_key):
                """Safely parse a float from a pandas row given a column key (lowercase)."""
                if not col_key or col_key not in cols:
                    return 0.0
                real_col = cols[col_key]
                val = row[real_col] if real_col in row.index else None
                if val is None or (isinstance(val, float) and pd.isna(val)):
                    return 0.0
                try:
                    return float(str(val).replace(',', '').replace('₹', '').replace('(', '-').strip())
                except (ValueError, TypeError):
                    return 0.0
            
            def parse_str_cell(row, col_key, default=""):
                """Safely get a string from a pandas row given a column key (lowercase)."""
                if not col_key or col_key not in cols:
                    return default
                real_col = cols[col_key]
                val = row[real_col] if real_col in row.index else None
                if val is None or (isinstance(val, float) and pd.isna(val)):
                    return default
                s = str(val).strip()
                return s if s not in ('nan', 'NaT', 'None', '') else default
            
            for _, row in df.iterrows():
                try:
                    date_val = parse_str_cell(row, date_col)
                    if not date_val:
                        continue
                    
                    debit = parse_float_cell(row, debit_col)
                    credit = parse_float_cell(row, credit_col)
                    amount = parse_float_cell(row, amount_col)
                    balance = parse_float_cell(row, balance_col)
                    
                    # If only amount column exists (no separate debit/credit), skip rows with 0 amount
                    if debit == 0 and credit == 0 and amount == 0:
                        continue
                        
                    transactions.append({
                        "date": date_val,
                        "description": parse_str_cell(row, desc_col),
                        "debit": debit,
                        "credit": credit,
                        "balance": balance,
                        "amount": amount,
                        "reference": parse_str_cell(row, ref_col),
                        "account_id": account_number,
                        "bank_name": bank_name
                    })
                except Exception as e:
                    pass  # Skip malformed rows silently
                    
        elif file_ext == '.pdf':
            import pdfplumber
            
            with pdfplumber.open(file_path) as pdf:
                # First pass: extract metadata from all pages
                all_text = ""
                for page in pdf.pages:
                    page_text = page.extract_text()
                    if page_text:
                        all_text += page_text + "\n"
                
                bank_name, account_number = extract_metadata_from_text(all_text)
                if not account_number:
                    account_number = f"ACCT-{file_id}"
                if not bank_name:
                    bank_name = f"Bank-{file_id}"
                
                # Second pass: extract transactions from tables
                for page in pdf.pages:
                    tables = page.extract_tables()
                    for table in (tables or []):
                        if not table or len(table) < 2:
                            continue
                        
                        # Find header row
                        header_idx = -1
                        for i, r in enumerate(table[:10]):
                            row_str = ' '.join([str(x).lower() for x in r if x])
                            if 'date' in row_str and any(k in row_str for k in ['description', 'particulars', 'narration']):
                                header_idx = i
                                break
                        
                        if header_idx < 0:
                            continue
                        
                        # Map columns using full row (including None cells)
                        header_row = table[header_idx]
                        col_map = {}
                        for i, h in enumerate(header_row):
                            if not h:
                                continue
                            hl = str(h).lower().strip()
                            if 'date' in hl and 'date' not in col_map:
                                col_map['date'] = i
                            elif any(k in hl for k in ['description', 'particulars', 'narration', 'remarks']):
                                col_map['desc'] = i
                            elif any(k in hl for k in ['debit', 'withdrawal']):
                                col_map['debit'] = i
                            elif any(k in hl for k in ['credit', 'deposit']):
                                col_map['credit'] = i
                            elif 'balance' in hl:
                                col_map['balance'] = i
                            elif 'amount' in hl and 'amount' not in col_map:
                                col_map['amount'] = i
                            elif any(k in hl for k in ['ref', 'chq', 'cheque']):
                                col_map['ref'] = i
                        
                        for row in table[header_idx + 1:]:
                            if not row or not any(row):
                                continue
                            try:
                                def get_cell(key):
                                    idx = col_map.get(key)
                                    if idx is None or idx >= len(row):
                                        return None
                                    return row[idx]
                                
                                def parse_num(key):
                                    val = get_cell(key)
                                    if not val:
                                        return 0.0
                                    val = str(val).replace(',', '').replace('₹', '').strip()
                                    try:
                                        return float(val)
                                    except ValueError:
                                        return 0.0
                                
                                date_val = get_cell('date')
                                if not date_val or not str(date_val).strip():
                                    continue
                                
                                transactions.append({
                                    "date": str(date_val).strip(),
                                    "description": str(get_cell('desc') or '').strip(),
                                    "debit": parse_num('debit'),
                                    "credit": parse_num('credit'),
                                    "balance": parse_num('balance'),
                                    "amount": parse_num('amount'),
                                    "reference": str(get_cell('ref') or '').strip(),
                                    "account_id": account_number,
                                    "bank_name": bank_name
                                })
                            except Exception:
                                pass
                
                # Fallback: text-based line-by-line extraction if no table transactions found
                has_valid = any(t.get('debit', 0) > 0 or t.get('credit', 0) > 0 or t.get('amount', 0) > 0 for t in transactions)
                if not has_valid:
                    transactions = []
                    date_pattern = re.compile(r'(\d{1,2}[-/]\d{1,2}[-/]\d{2,4})')
                    prev_balance = None
                    for page in pdf.pages:
                        text = page.extract_text()
                        if not text:
                            continue
                        for line in text.split('\n'):
                            line = line.strip()
                            date_match = date_pattern.match(line)
                            if not date_match:
                                continue
                            
                            numbers = re.findall(r'[\d,]+\.\d{2}', line)
                            if not numbers:
                                continue
                            
                            date = date_match.group(1)
                            balance_str = numbers[-1]
                            amount_str = numbers[-2] if len(numbers) > 1 else numbers[0]
                            
                            amount = float(amount_str.replace(',', ''))
                            balance = float(balance_str.replace(',', ''))
                            
                            # Extract description
                            start_idx = date_match.end()
                            end_idx = line.rfind(amount_str)
                            if end_idx < start_idx:
                                end_idx = len(line)
                            desc = line[start_idx:end_idx].strip()
                            
                            if line.endswith('Dr'):
                                balance = -balance
                            
                            debit, credit = 0.0, 0.0
                            if prev_balance is not None:
                                diff = balance - prev_balance
                                if abs(diff - amount) < 0.01:
                                    credit = amount
                                elif abs(diff + amount) < 0.01:
                                    debit = amount
                                else:
                                    debit = amount
                            else:
                                if 'credit' in desc.lower() or 'deposit' in desc.lower() or 'cr' in desc.lower():
                                    credit = amount
                                else:
                                    debit = amount
                            
                            prev_balance = balance
                            transactions.append({
                                "date": date,
                                "description": desc,
                                "debit": debit,
                                "credit": credit,
                                "balance": balance,
                                "reference": "",
                                "account_id": account_number,
                                "bank_name": bank_name
                            })

        elif file_ext in ['.png', '.jpg', '.jpeg', '.tiff', '.bmp', '.webp']:
            # OCR for scanned bank statement images
            try:
                from PIL import Image
                import pytesseract
            except ImportError:
                raise HTTPException(
                    status_code=500,
                    detail="OCR dependencies missing locally. Please run: pip install pytesseract Pillow"
                )

            img = Image.open(file_path)
            try:
                all_text = pytesseract.image_to_string(img)
            except pytesseract.TesseractNotFoundError:
                raise HTTPException(
                    status_code=500,
                    detail="Tesseract OCR binary not found. You must install Tesseract OCR for Windows and add it to your PATH."
                )

            bank_name, account_number = extract_metadata_from_text(all_text)
            if not account_number:
                account_number = f"ACCT-{file_id}"
            if not bank_name:
                bank_name = f"Bank-{file_id}"

            # Parse OCR text line by line (same regex parser used for PDF fallback)
            date_pattern = re.compile(
                r'(\d{1,2}[-/\.]\d{1,2}[-/\.]\d{2,4}|\d{1,2}\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\w*\s+\d{2,4})',
                re.IGNORECASE
            )
            number_pattern = re.compile(r'[\d,]+\.\d{2}')
            prev_balance = None

            for line in all_text.split('\n'):
                line = line.strip()
                if len(line) < 10:
                    continue
                date_match = date_pattern.search(line)
                if not date_match:
                    continue
                date = date_match.group(1)
                numbers = number_pattern.findall(line)
                if not numbers:
                    continue

                balance_str = numbers[-1]
                amount_str = numbers[-2] if len(numbers) > 1 else numbers[0]

                try:
                    amount = float(amount_str.replace(',', ''))
                    balance = float(balance_str.replace(',', ''))
                except (ValueError, TypeError):
                    continue

                if amount == 0:
                    continue

                start_idx = date_match.end()
                end_idx = line.rfind(amount_str)
                if end_idx < start_idx:
                    end_idx = len(line)
                desc = line[start_idx:end_idx].strip()

                debit, credit = 0.0, 0.0
                if prev_balance is not None:
                    diff = balance - prev_balance
                    if abs(diff - amount) < 0.01:
                        credit = amount
                    elif abs(diff + amount) < 0.01:
                        debit = amount
                    else:
                        debit = amount
                else:
                    if 'credit' in desc.lower() or 'deposit' in desc.lower() or 'cr' in desc.lower():
                        credit = amount
                    else:
                        debit = amount

                prev_balance = balance
                transactions.append({
                    "date": date,
                    "description": desc,
                    "debit": debit,
                    "credit": credit,
                    "balance": balance,
                    "reference": "",
                    "account_id": account_number,
                    "bank_name": bank_name
                })

        elif file_ext in ['.mp4', '.avi', '.mov', '.mkv']:
            # Video processing for screen recordings
            try:
                import cv2
                import pytesseract
            except ImportError:
                raise HTTPException(
                    status_code=500,
                    detail="Video dependencies missing locally. Please run: pip install opencv-python pytesseract"
                )

            cap = cv2.VideoCapture(file_path)
            if not cap.isOpened():
                raise HTTPException(status_code=400, detail="Could not open video file.")

            fps = cap.get(cv2.CAP_PROP_FPS)
            if fps == 0: fps = 30
            frame_skip = int(fps) # Extract 1 frame per second
            
            all_text = ""
            frame_count = 0
            
            while True:
                ret, frame = cap.read()
                if not ret:
                    break
                
                if frame_count % frame_skip == 0:
                    # Convert to grayscale for better OCR
                    gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
                    try:
                        text = pytesseract.image_to_string(gray)
                        all_text += text + "\n"
                    except pytesseract.TesseractNotFoundError:
                        cap.release()
                        raise HTTPException(
                            status_code=500,
                            detail="Tesseract OCR binary not found. You must install Tesseract OCR for Windows."
                        )
                frame_count += 1
            cap.release()

            bank_name, account_number = extract_metadata_from_text(all_text)
            if not account_number:
                account_number = f"ACCT-{file_id}"
            if not bank_name:
                bank_name = f"Bank-{file_id}"

            # Dedup lines since video frames often show the same transactions
            unique_lines = list(dict.fromkeys([l.strip() for l in all_text.split('\n') if len(l.strip()) > 10]))

            date_pattern = re.compile(
                r'(\d{1,2}[-/\.]\d{1,2}[-/\.]\d{2,4}|\d{1,2}\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\w*\s+\d{2,4})',
                re.IGNORECASE
            )
            number_pattern = re.compile(r'[\d,]+\.\d{2}')
            prev_balance = None

            for line in unique_lines:
                date_match = date_pattern.search(line)
                if not date_match:
                    continue
                date = date_match.group(1)
                numbers = number_pattern.findall(line)
                if not numbers:
                    continue

                balance_str = numbers[-1]
                amount_str = numbers[-2] if len(numbers) > 1 else numbers[0]

                try:
                    amount = float(amount_str.replace(',', ''))
                    balance = float(balance_str.replace(',', ''))
                except (ValueError, TypeError):
                    continue

                if amount == 0:
                    continue

                start_idx = date_match.end()
                end_idx = line.rfind(amount_str)
                if end_idx < start_idx:
                    end_idx = len(line)
                desc = line[start_idx:end_idx].strip()

                debit, credit = 0.0, 0.0
                if prev_balance is not None:
                    diff = balance - prev_balance
                    if abs(diff - amount) < 0.01:
                        credit = amount
                    elif abs(diff + amount) < 0.01:
                        debit = amount
                    else:
                        debit = amount
                else:
                    if 'credit' in desc.lower() or 'deposit' in desc.lower() or 'cr' in desc.lower():
                        credit = amount
                    else:
                        debit = amount

                prev_balance = balance
                transactions.append({
                    "date": date,
                    "description": desc,
                    "debit": debit,
                    "credit": credit,
                    "balance": balance,
                    "reference": "",
                    "account_id": account_number,
                    "bank_name": bank_name
                })

        else:
            raise HTTPException(
                status_code=400,
                detail=f"Unsupported file type: {file_ext}. Supported: PDF, XLSX, XLS, CSV, TXT, PNG, JPG, TIFF, BMP, MP4, AVI, MOV"
            )

        return {
            "output": {
                "bank_name": bank_name,
                "account_number": account_number,
                "statement_period_start": transactions[0]["date"] if transactions else "",
                "statement_period_end": transactions[-1]["date"] if transactions else "",
                "transactions": transactions
            }
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Extraction failed: {str(e)}")

