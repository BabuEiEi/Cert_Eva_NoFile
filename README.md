# ระบบค้นหาเกียรติบัตร + แบบประเมิน + Admin/Staff

เว็บแอปนี้ใช้ HTML/CSS/JavaScript เป็น frontend และใช้ Google Apps Script + Google Sheets เป็น backend/database โดยเกียรติบัตรถูก render เป็น HTML/CSS บนหน้าเว็บ แล้วแปลงเป็น PNG/JPEG ใน browser ด้วย `html2canvas` เมื่อผู้ใช้กดดาวน์โหลด

## ไฟล์ในโปรเจกต์

- `index.html` หน้า User สำหรับค้นหา ทำแบบประเมิน และดาวน์โหลดเกียรติบัตร
- `admin.html` หน้า Admin/Staff สำหรับจัดการข้อมูลและดูรายงาน
- `style.css` style กลางและ template เกียรติบัตร
- `GAS/Code.js` schema, setup database, helper, default settings/users/questions
- `GAS/Code_API.js` API router และ business logic
- `GAS/appsscript.json` manifest ของ Apps Script

## 1. สร้าง Google Sheet และติดตั้ง Apps Script

1. สร้าง Google Sheet ใหม่
2. เปิด `Extensions > Apps Script`
3. สร้างไฟล์ใน Apps Script ตามนี้:
   - `Code.js` แล้ววางเนื้อหาจาก `GAS/Code.js`
   - `Code_API.js` แล้ววางเนื้อหาจาก `GAS/Code_API.js`
   - `appsscript.json` แล้ววางเนื้อหาจาก `GAS/appsscript.json`
4. กด Save
5. เลือก function `setupDatabase` แล้วกด Run ครั้งแรก
6. อนุญาตสิทธิ์ตามที่ Apps Script ขอ

หลังรันสำเร็จ ระบบจะสร้างชีต:

- `Certificates`
- `Questions`
- `Responses`
- `Settings`
- `Users`

ค่า login เริ่มต้น:

- admin / `admin1234`
- staff / `staff1234`

ควรเปลี่ยน password ในชีต `Users` หรือผ่านเมนู Users หลัง deploy แล้ว

## 2. ตั้งค่า Settings

ชีต `Settings` มี key สำคัญ:

- `projectName` ชื่อโครงการที่แสดงบนหน้าเว็บและเกียรติบัตร
- `certDate` วันที่ออกเกียรติบัตร เช่น `19 มิถุนายน 2569`
- `certPrefix` prefix เลขเกียรติบัตร เช่น `CERT-`
- `startNumber` เลขเริ่มต้น
- `certCount` จำนวนที่ต้องการใช้เป็นข้อมูลประกอบ
- `ratingYear` ปีการศึกษา/ปีรายงาน
- `trainingGroups` รายชื่อกลุ่ม คั่นด้วย `|` เช่น `กลุ่มที่ 1|กลุ่มที่ 2|กลุ่มที่ 3`
- `folderId`, `templateId` เก็บไว้รองรับอนาคต ไม่จำเป็นสำหรับการดาวน์โหลดภาพแบบ browser

## 3. Deploy Apps Script Web App

1. ใน Apps Script กด `Deploy > New deployment`
2. เลือก type เป็น `Web app`
3. ตั้งค่า:
   - Execute as: `Me`
   - Who has access: `Anyone`
4. กด Deploy
5. copy Web App URL ที่ได้

เมื่อแก้ `Code.js` หรือ `Code_API.js` แล้ว ต้อง deploy version ใหม่ เว็บที่ใช้งานจริงจึงจะเห็นโค้ดล่าสุด

## 4. ใส่ Web App URL ใน Frontend

เปิด `index.html` และ `admin.html` แล้วแก้บรรทัด:

```js
const API_URL = localStorage.getItem("GAS_API_URL") || "";
```

เป็น:

```js
const API_URL = "https://script.google.com/macros/s/xxxxxxxxxxxx/exec";
```

หรือไม่แก้ไฟล์ แต่เปิด browser console แล้วตั้งค่า:

```js
localStorage.setItem("GAS_API_URL", "https://script.google.com/macros/s/xxxxxxxxxxxx/exec");
```

จากนั้น reload หน้าเว็บ

## 5. วิธีใช้งาน User

1. เปิด `index.html`
2. ค้นหาด้วยชื่อ-นามสกุล โรงเรียน หรือกลุ่มผู้อบรม
3. ถ้ายังไม่ประเมิน ให้กด `ทำแบบประเมิน`
4. ระบบโหลดคำถามจาก API `getQuestions`
5. ระบบตรวจคำถาม required และตรวจว่ากลุ่มผู้อบรมที่เลือกตรงกับข้อมูลเกียรติบัตร
6. เมื่อส่งสำเร็จ ระบบบันทึกลงชีต `Responses` และเปิด preview เกียรติบัตร
7. กด `ดาวน์โหลด PNG` หรือ `ดาวน์โหลด JPEG`

## 6. Flow การดาวน์โหลดเกียรติบัตรเป็นภาพ

ระบบไม่สร้างไฟล์ภาพเก็บไว้ใน Google Drive เป็นค่าเริ่มต้น

ลำดับการทำงานคือ:

1. หน้าเว็บสร้าง element เกียรติบัตรจาก HTML/CSS
2. เติมข้อมูล `certNo`, `fullName`, `school`, `group`, `dateGroup`, `certDate`, `projectName`
3. เมื่อกดดาวน์โหลด จะรอ `document.fonts.ready`
4. เรียก `html2canvas(certificateElement, { scale: 2, useCORS: true })`
5. แปลง canvas เป็น `dataURL`
6. สร้างลิงก์ download ชื่อ `เกียรติบัตร_{certNo}.png` หรือ `.jpg`

## 7. วิธีใช้งาน Admin/Staff

เปิด `admin.html` แล้ว login

เมนูที่มี:

- Dashboard: จำนวนเกียรติบัตร ผลประเมิน สถานะ และคะแนนเฉลี่ย
- รายชื่อเกียรติบัตร: เพิ่ม/แก้ไข/ลบ/import CSV/Excel/download template/รันเลขใหม่
- คำถามแบบประเมิน: เพิ่ม/แก้ไข/soft delete คำถาม
- ผลการประเมิน: part1 radio count/percent, part2 mean/sample SD/interpret, part3 textarea
- ตั้งค่าระบบ: เฉพาะ admin
- Users: เฉพาะ admin

Staff ใช้จัดการรายชื่อ คำถาม ผลประเมิน และสร้างสถานะ preview ได้ แต่ไม่เห็นเมนู admin-only

## 8. รูปแบบ import CSV/Excel

คอลัมน์ที่รองรับ:

```csv
runNo,certNo,fullName,school,group,dateGroup,status,fileUrl
```

ถ้าไม่ใส่ `runNo` ระบบจะรันต่อจากเลขสูงสุดในชีต

ถ้าไม่ใส่ `certNo` ระบบจะสร้างจาก `certPrefix + runNo`

## 9. ข้อจำกัดและคำแนะนำเรื่อง html2canvas

- ถ้าใช้ภาพ background จากต่าง domain ต้องเปิด CORS หรือใช้ภาพที่เข้าถึงได้แบบ public ไม่เช่นนั้น canvas อาจ export ไม่ได้
- ฟอนต์ไทยควรโหลดจาก Google Fonts และรอ `document.fonts.ready` ก่อน capture
- ถ้าฟอนต์หรือภาพยังโหลดไม่ทัน ภาพที่ export อาจ fallback เป็นฟอนต์ระบบหรือภาพหาย
- ถ้าต้องการความคมชัดขึ้น เพิ่มค่า `scale` ใน `html2canvas` แต่ไฟล์จะใหญ่ขึ้นและใช้ RAM มากขึ้น
- ถ้า template มีเงา/ฟิลเตอร์ซับซ้อน บาง browser อาจ render ต่างกันเล็กน้อย
- หากต้องการเก็บสำเนาในอนาคต สามารถเพิ่ม action ฝั่ง backend เพื่อรับ base64 แล้วบันทึกลง Drive ได้ แต่ไม่ใช่ flow หลักของระบบนี้

## 10. การแก้ปัญหาเบื้องต้น

- ขึ้น “ยังไม่ได้ตั้งค่า API URL”: ใส่ Web App URL ใน `API_URL` หรือ `localStorage.GAS_API_URL`
- API แจ้งไม่พบชีต: รัน `setupDatabase()` ก่อน
- แก้ backend แล้วหน้าเว็บยังทำงานแบบเดิม: deploy Apps Script version ใหม่
- Login ไม่ได้: ตรวจชีต `Users` ว่า role/password ตรงกัน
- ส่งแบบประเมินไม่ได้: ตรวจว่าคำถาม required ถูกตอบครบ และคำถามกลุ่มผู้อบรมเลือกตรงกับ `Certificates.group`
- Import แล้ว certNo ซ้ำ: แก้เลข certNo หรือปล่อยว่างให้ระบบสร้างให้
- วันที่แสดงแปลก: ใช้ `yyyy-mm-dd` หรือข้อความไทยที่มีปี พ.ศ. เช่น `19 มิถุนายน 2569`

## 11. หมายเหตุด้านความปลอดภัย

ระบบนี้เหมาะกับงานภายใน/กึ่งสาธารณะที่ใช้ Apps Script เป็น backend อย่างรวดเร็ว โดยมี token แบบง่ายจาก role/password สำหรับ Admin/Staff แต่ไม่ใช่ authentication ระดับ enterprise หากข้อมูลมีความอ่อนไหวสูง ควรเพิ่ม OAuth/Google login, audit log และ policy การเข้าถึงชีตให้เข้มขึ้น
