const $ = (id) => document.getElementById(id);
let cvText = "";
let latestReport = null;

if (window.pdfjsLib) {
  pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
}

document.querySelectorAll(".tab").forEach(tab => {
  tab.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach(t => t.classList.toggle("active", t === tab));
    document.querySelectorAll(".panel").forEach(p => p.classList.toggle("active", p.id === `${tab.dataset.tab}-panel`));
  });
});

$("manual-toggle").addEventListener("click", () => {
  $("manual-area").classList.toggle("hidden");
  $("manual-toggle").querySelector("span").textContent = $("manual-area").classList.contains("hidden") ? "＋" : "−";
});
$("scan-text-btn").addEventListener("click", () => {
  const text = $("cv-text").value.trim();
  if (text.length < 80) return toast("Please paste more of your CV text before scanning.");
  cvText = text;
  runScan();
});
$("cv-file").addEventListener("change", e => {
  if (e.target.files[0]) handleFile(e.target.files[0]);
});
const drop = $("drop-zone");
["dragenter","dragover"].forEach(ev => drop.addEventListener(ev, e => {e.preventDefault();drop.classList.add("dragover");}));
["dragleave","drop"].forEach(ev => drop.addEventListener(ev, e => {e.preventDefault();drop.classList.remove("dragover");}));
drop.addEventListener("drop", e => {const f=e.dataTransfer.files[0];if(f)handleFile(f);});

async function handleFile(file) {
  if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) return toast("Please upload a PDF file.");
  if (file.size > 10 * 1024 * 1024) return toast("Your PDF is larger than 10 MB. Please choose a smaller file.");
  if (!window.pdfjsLib) return toast("PDF reader could not load. Please paste your CV text instead.");
  $("file-status").textContent = `Reading ${file.name}...`;
  try {
    const data = new Uint8Array(await file.arrayBuffer());
    const pdf = await pdfjsLib.getDocument({data}).promise;
    let pages = [];
    for (let i=1; i<=pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const content = await page.getTextContent();
      pages.push(content.items.map(item => item.str).join(" "));
    }
    cvText = pages.join("\n");
    if (cvText.trim().length < 60) {
      $("file-status").textContent = "No readable text found in this PDF.";
      return toast("This may be a scanned image PDF. Try a text-based PDF or paste your CV text.");
    }
    $("file-status").textContent = `✓ ${file.name} loaded · ${pdf.numPages} page(s)`;
    runScan();
  } catch (err) {
    console.error(err);
    $("file-status").textContent = "Could not read this PDF.";
    toast("We couldn't read that PDF. Please try another file.");
  }
}

const patterns = {
  contact: /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test.bind(null),
  phone: /(?:\+?\d[\d\s().-]{7,}\d)/,
  summary: /\b(professional summary|profile|career summary|personal statement|objective)\b/i,
  experience: /\b(work experience|professional experience|employment history|experience)\b/i,
  education: /\b(education|academic background|qualifications)\b/i,
  skills: /\b(skills|core competencies|technical skills|key skills)\b/i,
  dates: /\b(19|20)\d{2}\b/,
  action: /\b(achieved|managed|developed|implemented|improved|created|led|analysed|analyzed|coordinated|delivered|increased|reduced|designed|supported|organised|organized|built|resolved|streamlined)\b/i,
  numbers: /\b\d+(?:\.\d+)?%?\b/
};

function analyse(text) {
  const t = text.replace(/\s+/g," ").trim();
  const checks = [
    {name:"Contact information",weight:15,ok: /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test(t) && patterns.phone.test(t), partial:/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test(t)||patterns.phone.test(t),good:"Your CV appears to include contact details.",bad:"Add a professional email address and a reachable phone number.",mid:"Check that both your email address and phone number are easy to find."},
    {name:"Clear CV sections",weight:20,ok:[patterns.experience,patterns.education,patterns.skills].every(r=>r.test(t)),partial:[patterns.experience,patterns.education,patterns.skills].some(r=>r.test(t)),good:"Your CV uses recognisable sections.",bad:"Add clear headings for Experience, Education and Skills.",mid:"Use standard headings such as Experience, Education and Skills."},
    {name:"Professional profile",weight:10,ok:patterns.summary.test(t),partial:false,good:"A profile or summary section helps introduce your value.",bad:"Add a short professional profile tailored to the roles you want."},
    {name:"Relevant skills",weight:15,ok:patterns.skills.test(t) && /\b(communication|excel|microsoft|sql|python|javascript|project management|analysis|analytical|customer service|teamwork|leadership|data|reporting)\b/i.test(t),partial:patterns.skills.test(t),good:"Your CV has a skills section with recognisable skills.",bad:"Add a dedicated Skills section and list relevant, specific skills.",mid:"Include specific tools, technical skills and role-related capabilities."},
    {name:"Achievement-focused wording",weight:15,ok:patterns.action.test(t) && patterns.numbers.test(t),partial:patterns.action.test(t),good:"You use action-oriented language and measurable details.",bad:"Start bullet points with action verbs and add measurable outcomes where truthful.",mid:"Add measurable outcomes to show the impact of your work."},
    {name:"Employment dates",weight:10,ok:patterns.dates.test(t),partial:false,good:"Year references were found in your CV.",bad:"Include clear dates for work experience and education."},
    {name:"Readable CV length",weight:15,ok:t.length>=900 && t.length<=9000,partial:t.length>=450 && t.length<=12000,good:"The amount of text looks within a practical range for many CVs.",bad:"Your CV text looks unusually short or long. Review for missing detail or unnecessary repetition.",mid:"Review the length: keep relevant detail and remove repetition."}
  ];
  let score=0;
  checks.forEach(c=>score += c.weight*(c.ok?1:c.partial?.5:0));
  score=Math.round(score);
  const strengths=checks.filter(c=>c.ok).map(c=>c.good);
  const issues=checks.filter(c=>!c.ok).map(c=>c.partial?c.mid:c.bad);
  if (strengths.length===0) strengths.push("The scan has extracted text successfully. Use the recommendations to strengthen your CV.");
  const keywordSet=["communication","problem solving","teamwork","leadership","project management","data analysis","reporting","Microsoft Excel","SQL","customer service","stakeholder management","requirements gathering","process improvement","documentation","time management"];
  const found=keywordSet.filter(k=>new RegExp(k.replace(/[.*+?^${}()|[\]\\]/g,"\\$&"),"i").test(t));
  return {score,checks,strengths,issues,found,wordCount:t.split(/\s+/).filter(Boolean).length,charCount:t.length};
}

function runScan() {
  const report=analyse(cvText);
  latestReport={...report,cvText,jobTitle:"",jobMatch:null};
  renderReport(report,"CV scan results");
  $("results").classList.remove("hidden");
  $("results").scrollIntoView({behavior:"smooth",block:"start"});
}
function renderReport(report,title) {
  $("report-title").textContent=title;
  $("score-number").textContent=report.score;
  $("score-ring").style.background=`conic-gradient(var(--gold) ${report.score*3.6}deg,#29262a 0deg)`;
  const label=report.score>=80?"Strong foundation":report.score>=60?"Good start":"Needs improvement";
  $("score-label").textContent=label;
  $("score-summary").textContent=`We reviewed approximately ${report.wordCount} words and found ${report.issues.length} area(s) to improve.`;
  $("score-breakdown").innerHTML=report.checks.map(c=>{
    const points=Math.round(c.weight*(c.ok?1:c.partial?.5:0));
    return `<div class="metric"><div class="metric-top"><span>${escapeHTML(c.name)}</span><span>${points}/${c.weight}</span></div><div class="bar"><i style="width:${points/c.weight*100}%"></i></div></div>`;
  }).join("");
  $("strengths-list").innerHTML=report.strengths.map(x=>`<li>${escapeHTML(x)}</li>`).join("");
  $("issues-list").innerHTML=report.issues.length?report.issues.map(x=>`<li>${escapeHTML(x)}</li>`).join(""):"<li>No major gaps were detected in these basic checks. Keep tailoring your CV to each role.</li>";
  $("keyword-heading").textContent=report.jobMatch?"Job-specific keyword match":"General skills keyword check";
  $("keyword-summary").textContent=report.jobMatch?`Matched ${report.jobMatch.matched.length} of ${report.jobMatch.total} suggested keywords from the job description.`:"These are examples of commonly useful workplace and technical keywords. Only include skills you genuinely have.";
  const chips=report.jobMatch?[
    ...report.jobMatch.matched.map(k=>({k,yes:true})),
    ...report.jobMatch.missing.slice(0,18).map(k=>({k,yes:false}))
  ]:report.found.map(k=>({k,yes:true}));
  $("keyword-chips").innerHTML=chips.length?chips.map(x=>`<span class="chip ${x.yes?"":"missing"}">${x.yes?"✓ ":"＋ "}${escapeHTML(x.k)}</span>`).join(""):"<span class='muted'>No example keywords detected yet.</span>";
}
$("match-btn").addEventListener("click",()=>{
  if(cvText.length<60){toast("Upload or paste your CV in the CV Scan tab first.");document.querySelector('[data-tab="scan"]').click();return;}
  const job=$("job-description").value.trim();
  if(job.length<50)return toast("Please paste a fuller job description to get a useful comparison.");
  const words=job.toLowerCase().match(/[a-z][a-z+#.-]{2,}/g)||[];
  const stop=new Set("the and for with you your are will this that from have has our their they about into work role job candidate ability skills experience required requirements responsibilities including preferred".split(" "));
  const freq={};words.forEach(w=>{if(!stop.has(w))freq[w]=(freq[w]||0)+1;});
  const terms=Object.entries(freq).sort((a,b)=>b[1]-a[1]).map(x=>x[0]).filter(w=>w.length>2).slice(0,30);
  const matched=terms.filter(k=>new RegExp(`\\b${escapeRegExp(k)}\\b`,"i").test(cvText));
  const missing=terms.filter(k=>!matched.includes(k));
  const percent=terms.length?Math.round(matched.length/terms.length*100):0;
  const base=analyse(cvText);
  const weighted=Math.round(base.score*.55+percent*.45);
  const result={...base,score:weighted,jobMatch:{matched,missing,total:terms.length,percent}};
  latestReport={...result,cvText,jobTitle:$("job-title").value.trim()||"Target role",jobDescription:job};
  renderReport(result,"Job match results");
  $("score-label").textContent=percent>=70?"Strong keyword overlap":percent>=45?"Some keyword overlap":"Low keyword overlap";
  $("score-summary").textContent=`Your CV contains ${matched.length} of ${terms.length} key terms identified in this job description (${percent}% keyword overlap).`;
  $("results").classList.remove("hidden");
  $("results").scrollIntoView({behavior:"smooth",block:"start"});
});
$("reset-btn").addEventListener("click",()=>{
  cvText="";latestReport=null;$("cv-file").value="";$("cv-text").value="";$("file-status").textContent="or drag and drop your PDF here";
  $("results").classList.add("hidden");$("job-description").value="";$("job-title").value="";
  document.querySelector('[data-tab="scan"]').click();window.scrollTo({top:0,behavior:"smooth"});
});
$("download-btn").addEventListener("click",()=>{
  if(!latestReport)return;
  const r=latestReport;
  const lines=["CV FIX PRO — CV ANALYSIS REPORT","================================",`Overall estimated score: ${r.score}/100`,`Words analysed: ${r.wordCount}`,`Target role: ${r.jobTitle||"General CV scan"}`,"","STRENGTHS",...r.strengths.map(x=>"- "+x),"","AREAS TO IMPROVE",...r.issues.map(x=>"- "+x)];
  if(r.jobMatch)lines.push("","JOB KEYWORD MATCH",`Keyword overlap: ${r.jobMatch.percent}%`,"Matched: "+r.jobMatch.matched.join(", "),"Consider adding (only if accurate): "+r.jobMatch.missing.join(", "));
  lines.push("","Note: This is an educational estimate, not a score from an employer's ATS.");
  const blob=new Blob([lines.join("\n")],{type:"text/plain"});
  const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download="CV-Fix-Pro-Report.txt";a.click();URL.revokeObjectURL(a.href);
});
$("copy-btn").addEventListener("click",async()=>{
  if(!latestReport)return;
  const r=latestReport;const text=`CV FIX PRO SCORE: ${r.score}/100\n\nStrengths:\n${r.strengths.join("\n")}\n\nImprovements:\n${r.issues.join("\n")}`;
  try{await navigator.clipboard.writeText(text);toast("Summary copied.");}catch(e){toast("Copy isn't available in this browser.");}
});
function escapeHTML(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function escapeRegExp(s){return s.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");}
let toastTimer;function toast(msg){const el=$("toast");el.textContent=msg;el.classList.add("show");clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove("show"),3000);}
