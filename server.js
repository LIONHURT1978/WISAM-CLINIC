require('dotenv').config();
const express = require('express');
const session = require('express-session');
const helmet = require('helmet');
const bcrypt = require('bcryptjs');
const Database = require('better-sqlite3');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');

const app = express();
const PORT = Number(process.env.PORT || 3210);
const HOST = process.env.HOST || '127.0.0.1';
const defaultDataRoot = process.env.LOCALAPPDATA || process.env.APPDATA
 ? path.join(process.env.LOCALAPPDATA || process.env.APPDATA, 'WISAM CLINIC', 'data')
 : path.join(__dirname, 'data');
const dbFile = path.resolve(process.env.DB_FILE || path.join(defaultDataRoot, 'wisam-clinic.sqlite'));
fs.mkdirSync(path.dirname(dbFile), { recursive: true });
const secretFile = path.join(path.dirname(dbFile), 'session-secret.txt');
let sessionSecret = process.env.SESSION_SECRET;
if (!sessionSecret) {
 try { sessionSecret = fs.readFileSync(secretFile, 'utf8').trim(); } catch (_) {}
 if (!sessionSecret) {
  sessionSecret = crypto.randomBytes(48).toString('hex');
  fs.writeFileSync(secretFile, sessionSecret, { mode: 0o600 });
 }
}
const db = new Database(dbFile);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');
db.exec(`
CREATE TABLE IF NOT EXISTS users (
 id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT UNIQUE NOT NULL,
 password_hash TEXT NOT NULL, full_name TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'admin',
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS patients (
 id INTEGER PRIMARY KEY AUTOINCREMENT, patient_no TEXT UNIQUE NOT NULL,
 full_name TEXT NOT NULL, gender TEXT, birth_date TEXT, phone TEXT, address TEXT,
 blood_type TEXT, allergies TEXT, chronic_diseases TEXT, notes TEXT,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS appointments (
 id INTEGER PRIMARY KEY AUTOINCREMENT, patient_id INTEGER NOT NULL REFERENCES patients(id),
 specialty TEXT, doctor_name TEXT, appointment_date TEXT NOT NULL, appointment_time TEXT NOT NULL,
 reason TEXT, status TEXT NOT NULL DEFAULT 'scheduled', notes TEXT,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
`);
try { db.exec("ALTER TABLE appointments ADD COLUMN room_name TEXT NOT NULL DEFAULT ''"); } catch(e) { if(!String(e.message).includes('duplicate column')) throw e; }
try { db.exec("ALTER TABLE appointments ADD COLUMN duration_minutes INTEGER NOT NULL DEFAULT 30"); } catch(e) { if(!String(e.message).includes('duplicate column')) throw e; }
db.exec(`
CREATE TABLE IF NOT EXISTS visits (
 id INTEGER PRIMARY KEY AUTOINCREMENT, patient_id INTEGER NOT NULL REFERENCES patients(id),
 appointment_id INTEGER REFERENCES appointments(id), visit_date TEXT NOT NULL,
 specialty TEXT, doctor_name TEXT, chief_complaint TEXT, examination TEXT, diagnosis TEXT,
 blood_pressure TEXT, temperature TEXT, pulse TEXT, weight TEXT, height TEXT,
 treatment_plan TEXT, follow_up_date TEXT, notes TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS prescriptions (
 id INTEGER PRIMARY KEY AUTOINCREMENT, visit_id INTEGER NOT NULL REFERENCES visits(id) ON DELETE CASCADE,
 medication TEXT NOT NULL, dosage TEXT, frequency TEXT, duration TEXT, instructions TEXT
);
CREATE TABLE IF NOT EXISTS lab_orders (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 patient_id INTEGER NOT NULL REFERENCES patients(id),
 visit_id INTEGER REFERENCES visits(id),
 order_date TEXT NOT NULL,
 test_name TEXT NOT NULL,
 price REAL NOT NULL DEFAULT 0,
 specimen TEXT,
 notes TEXT,
 result TEXT,
 unit TEXT,
 reference_range TEXT,
 result_notes TEXT,
 status TEXT NOT NULL DEFAULT 'pending',
 completed_at TEXT,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_lab_orders_patient ON lab_orders(patient_id);
CREATE INDEX IF NOT EXISTS idx_lab_orders_date ON lab_orders(order_date);
CREATE TABLE IF NOT EXISTS lab_tests (id INTEGER PRIMARY KEY AUTOINCREMENT,test_name TEXT NOT NULL UNIQUE,category TEXT NOT NULL DEFAULT '',price REAL NOT NULL DEFAULT 0,specimen TEXT NOT NULL DEFAULT '',unit TEXT NOT NULL DEFAULT '',reference_range TEXT NOT NULL DEFAULT '',turnaround TEXT NOT NULL DEFAULT '',active INTEGER NOT NULL DEFAULT 1,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE INDEX IF NOT EXISTS idx_lab_tests_active ON lab_tests(active,test_name);
`);
try { db.exec("ALTER TABLE lab_orders ADD COLUMN test_catalog_id INTEGER REFERENCES lab_tests(id)"); } catch(e) { if(!String(e.message).includes('duplicate column')) throw e; }
db.exec(`
CREATE TABLE IF NOT EXISTS medicines (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 medicine_name TEXT NOT NULL,
 generic_name TEXT,
 category TEXT,
 barcode TEXT,
 batch_number TEXT,
 quantity REAL NOT NULL DEFAULT 0,
 unit TEXT NOT NULL DEFAULT 'علبة',
 purchase_price REAL NOT NULL DEFAULT 0,
 sale_price REAL NOT NULL DEFAULT 0,
 expiry_date TEXT,
 supplier TEXT,
 min_quantity REAL NOT NULL DEFAULT 5,
 notes TEXT,
 active INTEGER NOT NULL DEFAULT 1,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS medicine_movements (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 medicine_id INTEGER NOT NULL REFERENCES medicines(id),
 movement_type TEXT NOT NULL CHECK(movement_type IN ('in','out')),
 quantity REAL NOT NULL,
 movement_date TEXT NOT NULL,
 reason TEXT,
 notes TEXT,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_medicines_expiry ON medicines(expiry_date);
CREATE INDEX IF NOT EXISTS idx_medicine_movements_medicine ON medicine_movements(medicine_id);
CREATE TABLE IF NOT EXISTS invoices (
 id INTEGER PRIMARY KEY AUTOINCREMENT, patient_id INTEGER NOT NULL REFERENCES patients(id),
 visit_id INTEGER REFERENCES visits(id), invoice_date TEXT NOT NULL,
 description TEXT, amount REAL NOT NULL DEFAULT 0, paid REAL NOT NULL DEFAULT 0,
 payment_method TEXT, notes TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS doctors (
 id INTEGER PRIMARY KEY AUTOINCREMENT, full_name TEXT NOT NULL, specialty TEXT NOT NULL,
 phone TEXT, email TEXT, room TEXT, consultation_fee REAL NOT NULL DEFAULT 0,
 notes TEXT, active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS expenses (
 id INTEGER PRIMARY KEY AUTOINCREMENT, expense_date TEXT NOT NULL,
 category TEXT NOT NULL, description TEXT, amount REAL NOT NULL DEFAULT 0,
 payment_method TEXT, notes TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_appointments_date ON appointments(appointment_date);
CREATE INDEX IF NOT EXISTS idx_visits_patient ON visits(patient_id);
CREATE INDEX IF NOT EXISTS idx_invoices_date ON invoices(invoice_date);
`);

app.disable('x-powered-by');
app.use(helmet({ contentSecurityPolicy: { directives: { defaultSrc: ["'self'"], scriptSrc: ["'self'"], styleSrc: ["'self'"], imgSrc: ["'self'", 'data:'], connectSrc: ["'self'"] } } }));
app.use(express.json({ limit: '1mb' }));
app.use(session({
 secret: sessionSecret,
 resave: false, saveUninitialized: false,
 cookie: { httpOnly: true, sameSite: 'strict', secure: false, maxAge: 8 * 60 * 60 * 1000 }
}));
app.use(express.static(path.join(__dirname, 'public')));

const wrap = fn => (req, res, next) => { try { fn(req, res, next); } catch (e) { next(e); } };
try { db.exec("ALTER TABLE users ADD COLUMN active INTEGER NOT NULL DEFAULT 1"); } catch(e) { if(!String(e.message).includes('duplicate column')) throw e; }
try { db.exec("ALTER TABLE invoices ADD COLUMN lab_order_id INTEGER REFERENCES lab_orders(id)"); } catch(e) { if(!String(e.message).includes('duplicate column')) throw e; }
try { db.exec("ALTER TABLE invoices ADD COLUMN status TEXT NOT NULL DEFAULT 'unpaid'"); } catch(e) { if(!String(e.message).includes('duplicate column')) throw e; }
db.exec(`
 CREATE UNIQUE INDEX IF NOT EXISTS idx_invoices_lab_order ON invoices(lab_order_id) WHERE lab_order_id IS NOT NULL;
 CREATE TABLE IF NOT EXISTS invoice_payments (
  id INTEGER PRIMARY KEY AUTOINCREMENT, invoice_id INTEGER NOT NULL REFERENCES invoices(id),
  payment_date TEXT NOT NULL, amount REAL NOT NULL CHECK(amount>0), payment_method TEXT NOT NULL DEFAULT 'نقداً',
  notes TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
 );
 CREATE INDEX IF NOT EXISTS idx_invoice_payments_invoice ON invoice_payments(invoice_id,payment_date);
 UPDATE invoices SET status=CASE WHEN paid>=amount AND amount>0 THEN 'paid' WHEN paid>0 THEN 'partial' ELSE 'unpaid' END WHERE status='unpaid' AND paid>0;
 INSERT INTO invoice_payments(invoice_id,payment_date,amount,payment_method,notes)
 SELECT i.id,i.invoice_date,i.paid,COALESCE(i.payment_method,'نقداً'),'دفعة سابقة قبل تفعيل سجل الدفعات'
 FROM invoices i WHERE i.paid>0 AND NOT EXISTS(SELECT 1 FROM invoice_payments p WHERE p.invoice_id=i.id);
 INSERT OR IGNORE INTO invoices(patient_id,visit_id,invoice_date,description,amount,paid,payment_method,notes,lab_order_id,status)
 SELECT l.patient_id,l.visit_id,l.order_date,'تحليل مختبري: '||l.test_name,l.price,0,'غير مدفوع','فاتورة مولدة تلقائياً من طلب المختبر',l.id,
 CASE WHEN l.status='cancelled' THEN 'void' ELSE 'unpaid' END
 FROM lab_orders l WHERE l.price>0;
`);
const rolePages = {
 admin:['dashboard','doctors','patients','appointments','visits','laboratory','medicines','billing','expenses','reports','users','about'],
 doctor:['dashboard','patients','appointments','visits','laboratory','medicines','about'],
 reception:['dashboard','patients','appointments','about'],
 lab:['dashboard','patients','laboratory','about'],
 pharmacist:['dashboard','patients','medicines','about'],
 accountant:['dashboard','billing','expenses','reports','about']
};
function canAccess(user,method,url){
 const path=url.split('?')[0],m=method.toUpperCase(),r=user.role||'admin';
 if(r==='admin') return true;
 if(path.startsWith('/api/users')||path==='/api/backup') return false;
 if(path==='/api/dashboard') return ['doctor','reception','lab','pharmacist','accountant'].includes(r);
 if(path.startsWith('/api/patients')) return ['doctor','reception','lab','pharmacist'].includes(r) && (m==='GET'||(r==='reception'&&['POST','PUT'].includes(m)));
 if(path.startsWith('/api/appointments')) return ['doctor','reception'].includes(r) && (m==='GET'||(r==='reception'&&m==='POST'));
 if(path.startsWith('/api/visits')) return r==='doctor';
 if(path.startsWith('/api/doctors')) return m==='GET'&&['doctor','reception'].includes(r);
 if(path.startsWith('/api/lab/tests')) return (r==='lab'||r==='doctor')&&(m==='GET'||(r==='lab'&&['POST','PUT'].includes(m)));
 if(path.startsWith('/api/lab/orders')) return (r==='lab'||r==='doctor')&&(m==='GET'||(r==='lab'&&['POST','PUT','PATCH'].includes(m)));
 if(path.startsWith('/api/medicines')) return (r==='pharmacist'||r==='doctor')&&(m==='GET'||(r==='pharmacist'&&['POST','PUT'].includes(m)));
 if(path.startsWith('/api/invoices')) return r==='accountant';
 if(path.startsWith('/api/expenses')) return r==='accountant';
 if(path.startsWith('/api/reports')) return r==='accountant';
 return false;
}
const auth = (req, res, next) => {
 if(!req.session.user) return res.status(401).json({error:'يرجى تسجيل الدخول'});
 if(!canAccess(req.session.user,req.method,req.originalUrl)) return res.status(403).json({error:'ليست لديك صلاحية لتنفيذ هذا الإجراء'});
 next();
};
const clean = v => typeof v === 'string' ? v.trim() : v;
const today = () => new Date().toISOString().slice(0,10);

app.get('/api/backup', auth, async (req,res,next) => {
 try { const target=path.join(os.tmpdir(),'wisam-clinic-backup-'+Date.now()+'.sqlite'); await db.backup(target); res.download(target,'wisam-clinic-backup.sqlite',()=>fs.rm(target,{force:true},()=>{})); } catch(e) { next(e); }
});

app.get('/api/status', wrap((req,res) => {
 res.json({ setup: db.prepare('SELECT COUNT(*) n FROM users').get().n === 0, user: req.session.user || null });
}));
app.post('/api/setup', wrap(async (req,res) => {
 if (db.prepare('SELECT COUNT(*) n FROM users').get().n) return res.status(403).json({error:'تم إعداد النظام مسبقاً'});
 const { username, password, full_name } = req.body;
 if (!username || !password || password.length < 10 || !full_name) return res.status(400).json({error:'أدخل الاسم واسم المستخدم وكلمة مرور لا تقل عن 10 أحرف'});
 const hash = await bcrypt.hash(password, 12);
 const info = db.prepare('INSERT INTO users(username,password_hash,full_name,role) VALUES(?,?,?,?)').run(clean(username),hash,clean(full_name),'admin');
 req.session.user = { id: info.lastInsertRowid, username, full_name, role:'admin' };
 res.json({ok:true,user:req.session.user});
}));
app.post('/api/login', wrap(async (req,res) => {
 const { username, password } = req.body;
 const user = db.prepare('SELECT * FROM users WHERE username=? AND active=1').get(clean(username || ''));
 if (!user || !await bcrypt.compare(password || '', user.password_hash)) return res.status(401).json({error:'اسم المستخدم أو كلمة المرور غير صحيحة'});
 req.session.user = { id:user.id, username:user.username, full_name:user.full_name, role:user.role };
 res.json({ok:true,user:req.session.user});
}));
app.post('/api/logout', auth, (req,res) => req.session.destroy(() => res.json({ok:true})));

app.get('/api/users', auth, wrap((req,res) => {
 res.json(db.prepare('SELECT id,username,full_name,role,active,created_at FROM users ORDER BY id').all());
}));
app.post('/api/users', auth, wrap(async (req,res) => {
 const b=req.body,roles=['admin','doctor','reception','lab','pharmacist','accountant'];
 if(!clean(b.username)||!clean(b.full_name)||!roles.includes(b.role)||!b.password||b.password.length<10) return res.status(400).json({error:'أدخل الاسم واسم المستخدم والدور وكلمة مرور لا تقل عن 10 أحرف'});
 const hash=await bcrypt.hash(b.password,12);
 try { const info=db.prepare('INSERT INTO users(username,password_hash,full_name,role,active) VALUES(?,?,?,?,1)').run(clean(b.username),hash,clean(b.full_name),b.role);res.json({id:info.lastInsertRowid}); }
 catch(e){if(String(e.message).includes('UNIQUE'))return res.status(409).json({error:'اسم المستخدم مستخدم مسبقاً'});throw e;}
}));
app.put('/api/users/:id', auth, wrap(async (req,res) => {
 const b=req.body,roles=['admin','doctor','reception','lab','pharmacist','accountant'],id=Number(req.params.id);
 if(!clean(b.full_name)||!roles.includes(b.role)||![0,1].includes(Number(b.active))) return res.status(400).json({error:'بيانات المستخدم غير صحيحة'});
 if(id===req.session.user.id&&Number(b.active)===0) return res.status(400).json({error:'لا يمكن تعطيل حسابك أثناء تسجيل الدخول'});
 const existing=db.prepare('SELECT id,role,active FROM users WHERE id=?').get(id);if(!existing)return res.status(404).json({error:'المستخدم غير موجود'});
 if(existing.role==='admin'&&existing.active===1&&(b.role!=='admin'||Number(b.active)===0)&&db.prepare("SELECT COUNT(*) n FROM users WHERE role='admin' AND active=1").get().n<=1) return res.status(400).json({error:'يجب إبقاء حساب مدير واحد نشط على الأقل'});
 if(b.password&&b.password.length<10)return res.status(400).json({error:'كلمة المرور يجب ألا تقل عن 10 أحرف'});
 if(b.password){const hash=await bcrypt.hash(b.password,12);db.prepare('UPDATE users SET full_name=?,role=?,active=?,password_hash=? WHERE id=?').run(clean(b.full_name),b.role,Number(b.active),hash,id);}
 else db.prepare('UPDATE users SET full_name=?,role=?,active=? WHERE id=?').run(clean(b.full_name),b.role,Number(b.active),id);
 res.json({ok:true});
}));
app.get('/api/dashboard', auth, wrap((req,res) => {
 const d = today();
 res.json({
 patients: db.prepare('SELECT COUNT(*) n FROM patients').get().n,
 todayAppointments: db.prepare("SELECT COUNT(*) n FROM appointments WHERE appointment_date=? AND status!='cancelled'").get(d).n,
 todayVisits: db.prepare('SELECT COUNT(*) n FROM visits WHERE visit_date=?').get(d).n,
 outstanding: db.prepare("SELECT COALESCE(SUM(amount-paid),0) n FROM invoices WHERE status!='void'").get().n,
 appointments: db.prepare(`SELECT a.*,p.full_name patient_name,p.patient_no FROM appointments a JOIN patients p ON p.id=a.patient_id WHERE a.appointment_date=? ORDER BY a.appointment_time LIMIT 12`).all(d)
 });
}));

app.get('/api/patients', auth, wrap((req,res) => {
 const q = '%' + clean(req.query.q || '') + '%';
 res.json(db.prepare('SELECT * FROM patients WHERE full_name LIKE ? OR patient_no LIKE ? OR phone LIKE ? ORDER BY id DESC LIMIT 500').all(q,q,q));
}));
app.post('/api/patients', auth, wrap((req,res) => {
 const b=req.body;
 if(!clean(b.full_name)) return res.status(400).json({error:'اسم المريض مطلوب'});
 const no = clean(b.patient_no) || 'WC-' + Date.now().toString().slice(-9);
 const info=db.prepare(`INSERT INTO patients(patient_no,full_name,gender,birth_date,phone,address,blood_type,allergies,chronic_diseases,notes) VALUES(@patient_no,@full_name,@gender,@birth_date,@phone,@address,@blood_type,@allergies,@chronic_diseases,@notes)`).run({...b,patient_no:no});
 res.json(db.prepare('SELECT * FROM patients WHERE id=?').get(info.lastInsertRowid));
}));
app.put('/api/patients/:id', auth, wrap((req,res) => {
 const b=req.body; const current=db.prepare('SELECT * FROM patients WHERE id=?').get(req.params.id);
 if(!current) return res.status(404).json({error:'المريض غير موجود'});
 const v={...current,...b,id:req.params.id,updated_at:new Date().toISOString()};
 db.prepare(`UPDATE patients SET patient_no=@patient_no,full_name=@full_name,gender=@gender,birth_date=@birth_date,phone=@phone,address=@address,blood_type=@blood_type,allergies=@allergies,chronic_diseases=@chronic_diseases,notes=@notes,updated_at=@updated_at WHERE id=@id`).run(v);
 res.json(db.prepare('SELECT * FROM patients WHERE id=?').get(req.params.id));
}));
app.get('/api/patients/:id', auth, wrap((req,res) => {
 const patient=db.prepare('SELECT * FROM patients WHERE id=?').get(req.params.id);
 if(!patient) return res.status(404).json({error:'المريض غير موجود'});
 res.json({patient,visits:db.prepare('SELECT * FROM visits WHERE patient_id=? ORDER BY visit_date DESC,id DESC').all(req.params.id),appointments:db.prepare('SELECT * FROM appointments WHERE patient_id=? ORDER BY appointment_date DESC').all(req.params.id),invoices:db.prepare('SELECT * FROM invoices WHERE patient_id=? ORDER BY invoice_date DESC').all(req.params.id)});
}));

app.get('/api/appointments', auth, wrap((req,res) => {
 const from=req.query.from || '0000-01-01', to=req.query.to || '9999-12-31';
 res.json(db.prepare(`SELECT a.*,p.full_name patient_name,p.patient_no FROM appointments a JOIN patients p ON p.id=a.patient_id WHERE appointment_date BETWEEN ? AND ? ORDER BY appointment_date,appointment_time`).all(from,to));
}));
function appointmentConflict(b){
 const duration=Math.max(10,Math.min(240,Number(b.duration_minutes||30)));
 const parts=String(b.appointment_time||'').split(':').map(Number);
 if(parts.length!==2||!Number.isInteger(parts[0])||!Number.isInteger(parts[1])||parts[0]<0||parts[0]>23||parts[1]<0||parts[1]>59) return 'وقت الموعد غير صحيح';
 const start=parts[0]*60+parts[1],end=start+duration;
 if(end>1440) return 'مدة الموعد تتجاوز نهاية اليوم';
 const existing=db.prepare("SELECT id,appointment_time,duration_minutes,doctor_name,room_name FROM appointments WHERE appointment_date=? AND status NOT IN ('cancelled','no_show')").all(b.appointment_date);
 for(const x of existing){
  const t=x.appointment_time.split(':').map(Number),otherStart=t[0]*60+t[1],otherEnd=otherStart+Number(x.duration_minutes||30);
  const overlaps=start<otherEnd&&otherStart<end;
  if(!overlaps) continue;
  const sameDoctor=b.doctor_name&&x.doctor_name&&b.doctor_name.trim().toLowerCase()===x.doctor_name.trim().toLowerCase();
  const sameRoom=b.room_name&&x.room_name&&b.room_name.trim().toLowerCase()===x.room_name.trim().toLowerCase();
  if(sameDoctor) return 'الطبيب لديه موعد آخر متداخل في هذا الوقت';
  if(sameRoom) return 'الغرفة محجوزة لموعد آخر في هذا الوقت';
 }
 return '';
}
app.post('/api/appointments', auth, wrap((req,res) => {
 const b=req.body;
 if(!b.patient_id||!b.appointment_date||!b.appointment_time) return res.status(400).json({error:'المريض والتاريخ والوقت حقول مطلوبة'});
 if(!/^\d{4}-\d{2}-\d{2}$/.test(b.appointment_date)) return res.status(400).json({error:'تاريخ الموعد غير صحيح'});
 const duration=Number(b.duration_minutes||30);
 if(!Number.isInteger(duration)||duration<10||duration>240) return res.status(400).json({error:'مدة الموعد يجب أن تكون بين 10 و240 دقيقة'});
 if(!db.prepare('SELECT id FROM patients WHERE id=?').get(b.patient_id)) return res.status(400).json({error:'المريض غير موجود'});
 const conflict=appointmentConflict({...b,duration_minutes:duration});
 if(conflict) return res.status(409).json({error:conflict});
 const info=db.prepare('INSERT INTO appointments(patient_id,specialty,doctor_name,appointment_date,appointment_time,reason,status,notes,room_name,duration_minutes) VALUES(?,?,?,?,?,?,?,?,?,?)').run(b.patient_id,b.specialty||'',b.doctor_name||'',b.appointment_date,b.appointment_time,b.reason||'','scheduled',b.notes||'',b.room_name||'',duration);
 res.json({id:info.lastInsertRowid});
}));
app.patch('/api/appointments/:id', auth, wrap((req,res) => {
 const allowed=['scheduled','arrived','completed','cancelled','no_show'];
 if(!allowed.includes(req.body.status)) return res.status(400).json({error:'حالة الموعد غير صحيحة'});
 db.prepare('UPDATE appointments SET status=? WHERE id=?').run(req.body.status,req.params.id); res.json({ok:true});
}));

app.get('/api/visits', auth, wrap((req,res) => res.json(db.prepare('SELECT v.*,p.full_name patient_name,p.patient_no FROM visits v JOIN patients p ON p.id=v.patient_id ORDER BY visit_date DESC,id DESC LIMIT 500').all())));
app.post('/api/visits', auth, wrap((req,res) => {
 const b=req.body;
 if(!b.patient_id||!b.diagnosis) return res.status(400).json({error:'اختر المريض وأدخل التشخيص'});
 const info=db.prepare(`INSERT INTO visits(patient_id,appointment_id,visit_date,specialty,doctor_name,chief_complaint,examination,diagnosis,blood_pressure,temperature,pulse,weight,height,treatment_plan,follow_up_date,notes) VALUES(@patient_id,@appointment_id,@visit_date,@specialty,@doctor_name,@chief_complaint,@examination,@diagnosis,@blood_pressure,@temperature,@pulse,@weight,@height,@treatment_plan,@follow_up_date,@notes)`).run({...b,visit_date:b.visit_date||today(),appointment_id:b.appointment_id||null});
 if(Array.isArray(b.prescriptions) || b.medication) {
  const ins=db.prepare('INSERT INTO prescriptions(visit_id,medication,dosage,frequency,duration,instructions) VALUES(?,?,?,?,?,?)');
  const items=Array.isArray(b.prescriptions)?b.prescriptions:[b];
  for(const p of items) if(p.medication) ins.run(info.lastInsertRowid,p.medication,p.dosage||'',p.frequency||'',p.duration||'',p.instructions||'');
 }
 if(b.appointment_id) db.prepare("UPDATE appointments SET status='completed' WHERE id=?").run(b.appointment_id);
 res.json({id:info.lastInsertRowid});
}));
app.get('/api/visits/:id', auth, wrap((req,res) => {
 const visit=db.prepare('SELECT v.*,p.full_name patient_name,p.patient_no,p.phone,p.birth_date,p.gender FROM visits v JOIN patients p ON p.id=v.patient_id WHERE v.id=?').get(req.params.id);
 if(!visit) return res.status(404).json({error:'الزيارة غير موجودة'});
 res.json({visit,prescriptions:db.prepare('SELECT * FROM prescriptions WHERE visit_id=?').all(req.params.id)});
}));

app.get('/api/invoices', auth, wrap((req,res) => res.json(db.prepare(`SELECT i.*,p.full_name patient_name,p.patient_no,l.test_name lab_test_name,
 CASE WHEN i.lab_order_id IS NOT NULL THEN 'مختبر' ELSE 'فاتورة يدوية' END source_label
 FROM invoices i JOIN patients p ON p.id=i.patient_id LEFT JOIN lab_orders l ON l.id=i.lab_order_id
 ORDER BY invoice_date DESC,id DESC LIMIT 500`).all())));
app.post('/api/invoices', auth, wrap((req,res) => {
 const b=req.body,amount=Number(b.amount),paid=Number(b.paid||0);
 if(!b.patient_id||!Number.isFinite(amount)||amount<=0||!Number.isFinite(paid)||paid<0||paid>amount)return res.status(400).json({error:'تحقق من المريض والمبلغ والدفعة؛ يجب ألا تتجاوز الدفعة قيمة الفاتورة'});
 const create=db.transaction(()=>{
  const info=db.prepare('INSERT INTO invoices(patient_id,visit_id,invoice_date,description,amount,paid,payment_method,notes,status) VALUES(?,?,?,?,?,?,?,?,?)').run(b.patient_id,b.visit_id||null,b.invoice_date||today(),b.description||'أجور كشف',amount,paid,b.payment_method||'نقداً',b.notes||'',paid===amount?'paid':paid>0?'partial':'unpaid');
  if(paid>0)db.prepare('INSERT INTO invoice_payments(invoice_id,payment_date,amount,payment_method,notes) VALUES(?,?,?,?,?)').run(info.lastInsertRowid,b.invoice_date||today(),paid,b.payment_method||'نقداً','دفعة عند إنشاء الفاتورة');
  return {id:info.lastInsertRowid};
 });
 res.json(create());
}));
app.post('/api/invoices/:id/payments', auth, wrap((req,res) => {
 const b=req.body,amount=Number(b.amount);
 if(!Number.isFinite(amount)||amount<=0)return res.status(400).json({error:'أدخل مبلغ دفعة أكبر من صفر'});
 const pay=db.transaction(()=>{
  const invoice=db.prepare('SELECT * FROM invoices WHERE id=?').get(req.params.id);
  if(!invoice)return {error:'الفاتورة غير موجودة',status:404};
  if(invoice.status==='void')return {error:'لا يمكن تسديد فاتورة ملغاة',status:409};
  const remaining=Number(invoice.amount)-Number(invoice.paid);
  if(amount>remaining+0.000001)return {error:'مبلغ الدفعة أكبر من المتبقي ('+remaining+')',status:400};
  db.prepare('INSERT INTO invoice_payments(invoice_id,payment_date,amount,payment_method,notes) VALUES(?,?,?,?,?)').run(invoice.id,b.payment_date||today(),amount,b.payment_method||'نقداً',clean(b.notes||''));
  const total=Number(invoice.paid)+amount,status=total>=Number(invoice.amount)?'paid':'partial';
  db.prepare('UPDATE invoices SET paid=?,status=?,payment_method=? WHERE id=?').run(total,status,b.payment_method||invoice.payment_method||'نقداً',invoice.id);
  return {ok:true,paid:total,remaining:Math.max(0,Number(invoice.amount)-total),status};
 });
 const result=pay();if(result.error)return res.status(result.status).json({error:result.error});res.json(result);
}));
app.get('/api/invoices/:id/payments', auth, wrap((req,res) => {
 if(!db.prepare('SELECT id FROM invoices WHERE id=?').get(req.params.id))return res.status(404).json({error:'الفاتورة غير موجودة'});
 res.json(db.prepare('SELECT * FROM invoice_payments WHERE invoice_id=? ORDER BY payment_date,id').all(req.params.id));
}));
app.get('/api/doctors', auth, wrap((req,res) => {
 res.json(db.prepare('SELECT * FROM doctors ORDER BY active DESC,full_name').all());
}));
app.post('/api/doctors', auth, wrap((req,res) => {
 const b=req.body;
 if(!clean(b.full_name)||!clean(b.specialty)) return res.status(400).json({error:'اسم الطبيب والتخصص مطلوبان'});
 const info=db.prepare('INSERT INTO doctors(full_name,specialty,phone,email,room,consultation_fee,notes) VALUES(?,?,?,?,?,?,?)').run(clean(b.full_name),clean(b.specialty),clean(b.phone||''),clean(b.email||''),clean(b.room||''),Math.max(0,Number(b.consultation_fee||0)),clean(b.notes||''));
 res.json({id:info.lastInsertRowid});
}));
app.put('/api/doctors/:id', auth, wrap((req,res) => {
 const b=req.body;
 if(!clean(b.full_name)||!clean(b.specialty)) return res.status(400).json({error:'اسم الطبيب والتخصص مطلوبان'});
 const info=db.prepare('UPDATE doctors SET full_name=?,specialty=?,phone=?,email=?,room=?,consultation_fee=?,notes=?,active=? WHERE id=?').run(clean(b.full_name),clean(b.specialty),clean(b.phone||''),clean(b.email||''),clean(b.room||''),Math.max(0,Number(b.consultation_fee||0)),clean(b.notes||''),b.active===false||b.active===0?0:1,req.params.id);
 if(!info.changes) return res.status(404).json({error:'الطبيب غير موجود'});
 res.json({ok:true});
}));
app.get('/api/medicines', auth, wrap((req,res) => {
 const rows=db.prepare(`SELECT m.*,
 CASE WHEN m.expiry_date IS NOT NULL AND m.expiry_date<>'' AND date(m.expiry_date)<date('now','localtime') THEN 'expired'
 WHEN m.expiry_date IS NOT NULL AND m.expiry_date<>'' AND date(m.expiry_date)<=date('now','localtime','+90 days') THEN 'near_expiry'
 WHEN m.quantity<=m.min_quantity THEN 'low_stock' ELSE 'normal' END stock_status
 FROM medicines m WHERE m.active=1 ORDER BY m.medicine_name`).all();
 res.json(rows);
}));
app.post('/api/medicines', auth, wrap((req,res) => {
 const b=req.body;
 if(!clean(b.medicine_name)) return res.status(400).json({error:'اسم الدواء مطلوب'});
 const n=Number(b.quantity||0),purchase=Number(b.purchase_price||0),sale=Number(b.sale_price||0),min=Number(b.min_quantity||0);
 if(![n,purchase,sale,min].every(Number.isFinite)||n<0||purchase<0||sale<0||min<0) return res.status(400).json({error:'تحقق من الكمية والأسعار والحد الأدنى'});
 const info=db.prepare('INSERT INTO medicines(medicine_name,generic_name,category,barcode,batch_number,quantity,unit,purchase_price,sale_price,expiry_date,supplier,min_quantity,notes) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)')
 .run(clean(b.medicine_name),clean(b.generic_name||''),clean(b.category||''),clean(b.barcode||''),clean(b.batch_number||''),n,clean(b.unit||'علبة'),purchase,sale,clean(b.expiry_date||''),clean(b.supplier||''),min,clean(b.notes||''));
 if(n>0) db.prepare("INSERT INTO medicine_movements(medicine_id,movement_type,quantity,movement_date,reason) VALUES(?,'in',?,?,?)").run(info.lastInsertRowid,n,today(),'رصيد افتتاحي');
 res.json({id:info.lastInsertRowid});
}));
app.put('/api/medicines/:id', auth, wrap((req,res) => {
 const b=req.body;
 if(!clean(b.medicine_name)) return res.status(400).json({error:'اسم الدواء مطلوب'});
 const p=Number(b.purchase_price||0),s=Number(b.sale_price||0),m=Number(b.min_quantity||0);
 if(![p,s,m].every(Number.isFinite)||p<0||s<0||m<0) return res.status(400).json({error:'الأسعار أو الحد الأدنى غير صحيح'});
 const info=db.prepare('UPDATE medicines SET medicine_name=?,generic_name=?,category=?,barcode=?,batch_number=?,unit=?,purchase_price=?,sale_price=?,expiry_date=?,supplier=?,min_quantity=?,notes=? WHERE id=?')
 .run(clean(b.medicine_name),clean(b.generic_name||''),clean(b.category||''),clean(b.barcode||''),clean(b.batch_number||''),clean(b.unit||'علبة'),p,s,clean(b.expiry_date||''),clean(b.supplier||''),m,clean(b.notes||''),req.params.id);
 if(!info.changes) return res.status(404).json({error:'الدواء غير موجود'});
 res.json({ok:true});
}));
app.post('/api/medicines/:id/movements', auth, wrap((req,res) => {
 const b=req.body,q=Number(b.quantity);
 if(!Number.isFinite(q)||q<=0||!['in','out'].includes(b.movement_type)) return res.status(400).json({error:'نوع الحركة والكمية غير صحيحين'});
 const tx=db.transaction(()=>{
  const item=db.prepare('SELECT id,quantity FROM medicines WHERE id=? AND active=1').get(req.params.id);
  if(!item) throw new Error('الدواء غير موجود');
  const next=item.quantity+(b.movement_type==='in'?q:-q);
  if(next<0) throw new Error('الكمية المصروفة أكبر من المخزون المتاح');
  db.prepare('UPDATE medicines SET quantity=? WHERE id=?').run(next,item.id);
  db.prepare('INSERT INTO medicine_movements(medicine_id,movement_type,quantity,movement_date,reason,notes) VALUES(?,?,?,?,?,?)').run(item.id,b.movement_type,q,b.movement_date||today(),clean(b.reason||''),clean(b.notes||''));
 });
 tx();res.json({ok:true});
}));
app.get('/api/medicines/:id/movements', auth, wrap((req,res) => res.json(db.prepare('SELECT * FROM medicine_movements WHERE medicine_id=? ORDER BY movement_date DESC,id DESC LIMIT 100').all(req.params.id))));
app.get('/api/lab/tests', auth, wrap((req,res) => {
 res.json(db.prepare('SELECT * FROM lab_tests ORDER BY active DESC,category,test_name').all());
}));
app.post('/api/lab/tests', auth, wrap((req,res) => {
 const b=req.body,price=Number(b.price||0);
 if(!clean(b.test_name)||!Number.isFinite(price)||price<0)return res.status(400).json({error:'اسم التحليل والسعر الصحيح مطلوبان'});
 try{const x=db.prepare('INSERT INTO lab_tests(test_name,category,price,specimen,unit,reference_range,turnaround,active) VALUES(?,?,?,?,?,?,?,1)').run(clean(b.test_name),clean(b.category||''),price,clean(b.specimen||''),clean(b.unit||''),clean(b.reference_range||''),clean(b.turnaround||''));res.json({id:x.lastInsertRowid});}
 catch(e){if(String(e.message).includes('UNIQUE'))return res.status(409).json({error:'اسم التحليل موجود مسبقاً'});throw e;}
}));
app.put('/api/lab/tests/:id', auth, wrap((req,res) => {
 const b=req.body,price=Number(b.price||0);
 if(!clean(b.test_name)||!Number.isFinite(price)||price<0||![0,1].includes(Number(b.active)))return res.status(400).json({error:'بيانات التحليل غير صحيحة'});
 try{const x=db.prepare('UPDATE lab_tests SET test_name=?,category=?,price=?,specimen=?,unit=?,reference_range=?,turnaround=?,active=? WHERE id=?').run(clean(b.test_name),clean(b.category||''),price,clean(b.specimen||''),clean(b.unit||''),clean(b.reference_range||''),clean(b.turnaround||''),Number(b.active),req.params.id);if(!x.changes)return res.status(404).json({error:'التحليل غير موجود'});res.json({ok:true});}
 catch(e){if(String(e.message).includes('UNIQUE'))return res.status(409).json({error:'اسم التحليل مستخدم لتحليل آخر'});throw e;}
}));
app.get('/api/lab/orders', auth, wrap((req,res) => {
 const rows=db.prepare(`SELECT l.*,p.full_name patient_name,p.patient_no,p.phone,i.id invoice_id,i.status invoice_status,i.amount invoice_amount,i.paid invoice_paid FROM lab_orders l JOIN patients p ON p.id=l.patient_id LEFT JOIN invoices i ON i.lab_order_id=l.id ORDER BY l.order_date DESC,l.id DESC LIMIT 1000`).all();
 res.json(rows);
}));
app.post('/api/lab/orders', auth, wrap((req,res) => {
 const b=req.body,test=b.test_catalog_id?db.prepare('SELECT * FROM lab_tests WHERE id=? AND active=1').get(Number(b.test_catalog_id)):null;
 if(!b.patient_id||(!test&&!clean(b.test_name)))return res.status(400).json({error:'اختر المريض والتحليل'});
 if(b.test_catalog_id&&!test)return res.status(400).json({error:'التحليل المختار غير متاح'});
 const name=test?test.test_name:clean(b.test_name),price=Number(test?test.price:(b.price||0));
 if(!Number.isFinite(price)||price<0)return res.status(400).json({error:'سعر التحليل غير صحيح'});
 const create=db.transaction(()=>{
  const info=db.prepare('INSERT INTO lab_orders(patient_id,visit_id,order_date,test_name,price,specimen,notes,test_catalog_id,unit,reference_range) VALUES(?,?,?,?,?,?,?,?,?,?)')
   .run(Number(b.patient_id),b.visit_id?Number(b.visit_id):null,b.order_date||today(),name,price,test?test.specimen:clean(b.specimen||''),clean(b.notes||''),test?test.id:null,test?test.unit:'',test?test.reference_range:'');
  let invoiceId=null;
  if(price>0){const inv=db.prepare("INSERT INTO invoices(patient_id,visit_id,invoice_date,description,amount,paid,payment_method,notes,lab_order_id,status) VALUES(?,?,?,?,?,0,'غير مدفوع',? ,?,'unpaid')").run(Number(b.patient_id),b.visit_id?Number(b.visit_id):null,b.order_date||today(),'تحليل مختبري: '+name,price,'فاتورة مولدة تلقائياً من طلب المختبر',info.lastInsertRowid);invoiceId=inv.lastInsertRowid;}
  return {id:info.lastInsertRowid,invoice_id:invoiceId};
 });
 res.json(create());
}));
app.put('/api/lab/orders/:id/result', auth, wrap((req,res) => {
 const b=req.body;
 if(!clean(b.result)) return res.status(400).json({error:'أدخل نتيجة التحليل قبل الحفظ'});
 const info=db.prepare("UPDATE lab_orders SET result=?,unit=?,reference_range=?,result_notes=?,status='completed',completed_at=? WHERE id=?")
  .run(clean(b.result),clean(b.unit||''),clean(b.reference_range||''),clean(b.result_notes||''),new Date().toISOString(),req.params.id);
 if(!info.changes) return res.status(404).json({error:'طلب التحليل غير موجود'});
 res.json({ok:true});
}));
app.patch('/api/lab/orders/:id/status', auth, wrap((req,res) => {
 const allowed=['pending','in_progress','completed','cancelled'];
 if(!allowed.includes(req.body.status))return res.status(400).json({error:'حالة الطلب غير صحيحة'});
 const current=db.prepare('SELECT id FROM lab_orders WHERE id=?').get(req.params.id);
 if(!current)return res.status(404).json({error:'طلب التحليل غير موجود'});
 if(req.body.status==='cancelled'){
  const linked=db.prepare('SELECT id,paid FROM invoices WHERE lab_order_id=?').get(req.params.id);
  if(linked&&Number(linked.paid)>0)return res.status(409).json({error:'لا يمكن إلغاء الطلب بعد تسجيل دفعة على فاتورته. راجع الحسابات أولاً.'});
 }
 const update=db.transaction(()=>{
  db.prepare('UPDATE lab_orders SET status=?,completed_at=? WHERE id=?').run(req.body.status,req.body.status==='completed'?new Date().toISOString():null,req.params.id);
  if(req.body.status==='cancelled')db.prepare("UPDATE invoices SET status='void' WHERE lab_order_id=? AND paid=0").run(req.params.id);
  else db.prepare("UPDATE invoices SET status='unpaid' WHERE lab_order_id=? AND status='void'").run(req.params.id);
 });
 update();res.json({ok:true});
}));
app.get('/api/lab/orders/:id', auth, wrap((req,res) => {
 const row=db.prepare(`SELECT l.*,p.full_name patient_name,p.patient_no,p.phone,p.birth_date,p.gender,i.id invoice_id,i.status invoice_status,i.amount invoice_amount,i.paid invoice_paid FROM lab_orders l JOIN patients p ON p.id=l.patient_id LEFT JOIN invoices i ON i.lab_order_id=l.id WHERE l.id=?`).get(req.params.id);
 if(!row) return res.status(404).json({error:'طلب التحليل غير موجود'});
 res.json(row);
}));
app.get('/api/expenses', auth, wrap((req,res) => res.json(db.prepare('SELECT * FROM expenses ORDER BY expense_date DESC,id DESC LIMIT 500').all())));
app.post('/api/expenses', auth, wrap((req,res) => {
 const b=req.body; if(!b.category||Number(b.amount)<=0) return res.status(400).json({error:'أدخل نوع المصروف ومبلغاً صحيحاً'});
 const info=db.prepare('INSERT INTO expenses(expense_date,category,description,amount,payment_method,notes) VALUES(?,?,?,?,?,?)').run(b.expense_date||today(),b.category,b.description||'',Number(b.amount),b.payment_method||'نقداً',b.notes||'');
 res.json({id:info.lastInsertRowid});
}));
app.get('/api/reports/summary', auth, wrap((req,res) => {
 const from=req.query.from||today().slice(0,7)+'-01', to=req.query.to||today();
 res.json({
 income:db.prepare("SELECT COALESCE(SUM(paid),0) n FROM invoices WHERE invoice_date BETWEEN ? AND ? AND status!='void'").get(from,to).n,
 expenses:db.prepare('SELECT COALESCE(SUM(amount),0) n FROM expenses WHERE expense_date BETWEEN ? AND ?').get(from,to).n,
 invoices:db.prepare('SELECT COUNT(*) n FROM invoices WHERE invoice_date BETWEEN ? AND ?').get(from,to).n,
 visits:db.prepare('SELECT COUNT(*) n FROM visits WHERE visit_date BETWEEN ? AND ?').get(from,to).n,
 newPatients:db.prepare('SELECT COUNT(*) n FROM patients WHERE substr(created_at,1,10) BETWEEN ? AND ?').get(from,to).n
 });
}));

app.use('/api', (err,req,res,next) => { console.error(err); if(res.headersSent) return next(err); res.status(500).json({error:'حدث خطأ داخلي. راجع سجل التشغيل.'}); });
app.get('*', (req,res) => res.sendFile(path.join(__dirname,'public','index.html')));
app.listen(PORT,HOST,() => console.log(`WISAM CLINIC running at http://${HOST}:${PORT}`));
