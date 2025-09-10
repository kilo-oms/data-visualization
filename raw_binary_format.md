# Raw Binary Data Format

Chương trình lưu raw binary data trực tiếp từ ZMQ vào file binary.

## Format

- **File extension**: `.bin`
- **Default file**: `mbo_mbp_raw_data.bin`
- **Format**: Binary file, mỗi message kết thúc bằng newline (`\n`)

## Structure

```
[Binary Message 1]\n
[Binary Message 2]\n
[Binary Message 3]\n
...
```

Mỗi dòng chứa:
1. Raw binary data từ ZMQ (FlatBuffer message)
2. Kết thúc bằng byte `\n` (0x0A)

## Sử dụng

### Lưu raw data:
```bash
# Default file
npm run dev

# Custom file
npm run dev -- --raw-data my_data.bin

# Chỉ MBP messages
npm run dev -- --topics mbp_snapshot,mbp_delta --raw-data mbp_only.bin
```

### Phân tích binary file:

#### 1. Đọc từng message với hexdump:
```bash
# Xem header của file
hexdump -C mbo_mbp_raw_data.bin | head -20

# Đếm số messages
grep -c $'\n' mbo_mbp_raw_data.bin
```

#### 2. Split messages bằng Python:
```python
#!/usr/bin/env python3
import sys

def split_binary_messages(filename):
    with open(filename, 'rb') as f:
        data = f.read()
    
    messages = data.split(b'\n')[:-1]  # Remove last empty element
    
    print(f"Found {len(messages)} messages")
    
    for i, msg in enumerate(messages):
        print(f"Message {i+1}: {len(msg)} bytes")
        # Save individual message
        with open(f'message_{i+1:04d}.bin', 'wb') as out:
            out.write(msg)

if __name__ == "__main__":
    split_binary_messages("mbo_mbp_raw_data.bin")
```

#### 3. Phân tích với FlatBuffers tools:
```bash
# Convert individual message to JSON (nếu có flatc)
flatc --json --raw-binary schema/orderbook.fbs -- message_0001.bin
```

#### 4. Đọc trực tiếp trong TypeScript:
```typescript
import fs from 'fs';

function readRawMessages(filename: string): Buffer[] {
    const data = fs.readFileSync(filename);
    return data.toString('binary').split('\n')
        .filter(line => line.length > 0)
        .map(line => Buffer.from(line, 'binary'));
}

const messages = readRawMessages('mbo_mbp_raw_data.bin');
console.log(`Loaded ${messages.length} messages`);
```

## Ưu điểm

1. **Compact**: Không overhead của JSON/hex encoding
2. **Fast**: Ghi trực tiếp binary data
3. **Authentic**: 100% giống data từ ZMQ
4. **Replay-able**: Có thể replay lại exact messages
5. **Analysis-ready**: Dễ split và phân tích từng message

## Size comparison

- Binary: ~232 bytes/message
- Hex string: ~464 bytes/message  
- JSON with metadata: ~800+ bytes/message

Binary format tiết kiệm ~50-70% storage space.