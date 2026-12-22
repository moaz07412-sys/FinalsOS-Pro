import express from "express";
import multer from "multer";
import OpenAI from "openai";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";

dotenv.config();
const app = express();
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024, files: 1 }
});
app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.static(path.join(__dirname, "public")));
app.use("/api/", rateLimit({ windowMs: 60_000, limit: 12, standardHeaders: true, legacyHeaders: false }));

const allowed = new Set([".pdf",".doc",".docx",".ppt",".pptx",".txt",".md",".csv",".xlsx",".xls"]);
const mimeFallback = {
  ".pdf":"application/pdf",".doc":"application/msword",
  ".docx":"application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".ppt":"application/vnd.ms-powerpoint",
  ".pptx":"application/vnd.openxmlformats-officedocument.presentationml.presentation",
  ".txt":"text/plain",".md":"text/markdown",".csv":"text/csv",
  ".xlsx":"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".xls":"application/vnd.ms-excel"
};

app.post("/api/assistant", upload.single("file"), async (req,res) => {
  try {
    if (!process.env.OPENAI_API_KEY) return res.status(503).json({error:"المساعد غير مفعّل بعد. أضف OPENAI_API_KEY إلى ملف .env على الخادم."});
    const question = String(req.body.question || "لخّص الملف للمذاكرة.").slice(0,6000);
    const content = [{type:"input_text",text:`أنت مساعد مذاكرة عربي واضح وصبور. اشرح بمستوى طالب جامعي، ونظّم الإجابة بعناوين ونقاط وأمثلة. لا تخترع محتوى غير موجود في الملف، وصرّح إذا كان جزء غير واضح.\n\nطلب الطالب: ${question}`}];
    if (req.file) {
      const ext = path.extname(req.file.originalname).toLowerCase();
      if (!allowed.has(ext)) return res.status(415).json({error:"نوع الملف غير مدعوم."});
      const dataUrl = `data:${req.file.mimetype || mimeFallback[ext]};base64,${req.file.buffer.toString("base64")}`;
      content.push({type:"input_file",filename:req.file.originalname.replace(/[^\w.\-\u0600-\u06FF]/g,"_"),file_data:dataUrl});
    }
    const client = new OpenAI({apiKey:process.env.OPENAI_API_KEY});
    const response = await client.responses.create({
      model: process.env.OPENAI_MODEL || "gpt-6.3-astra",
      input:[{role:"user",content}]
    });
    res.json({answer:response.output_text || "لم يتمكن النموذج من إنشاء إجابة نصية."});
  } catch (err) {
    console.error(err);
    res.status(500).json({error:"حصل خطأ أثناء تحليل الملف أو الاتصال بخدمة الذكاء الاصطناعي."});
  }
});

export default app;

if (process.env.NODE_ENV !== "production") {
  const port = process.env.PORT || 3000;
  app.listen(port, () => {
    console.log(`FinalsOS running at http://localhost:${port}`);
  });
}