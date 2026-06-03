const fs = require("fs");
const path = require("path");
const JSZip = require("jszip");

const ROOT = path.resolve(__dirname, "..");
const OUT = path.join(ROOT, "generated", "Evantor_AI_Weekly_Progress_Report_Weeks_1-11.docx");

const C = {
  ink: "111827",
  slate: "475569",
  muted: "64748B",
  line: "E2E8F0",
  paper: "FFF8F0",
  pink: "D62976",
  orange: "FA7E1E",
  indigo: "515BD4",
  cyan: "38BDF8",
  green: "22C55E",
  white: "FFFFFF",
  pale: "F8FAFC",
};

const weeks = [
  {
    week: "Week 1",
    focus: "Project framing and problem definition",
    completed: [
      "Defined Evantor AI as a two-sided AI-powered event marketplace for attendees and organisers.",
      "Clarified the core problem: fragmented event discovery for users and limited demand intelligence for organisers.",
      "Identified primary user roles: customer, organiser, and admin.",
      "Outlined initial scope for event discovery, AI recommendations, organiser analytics, and ticketing.",
    ],
    deliverables: "Initial project concept, problem statement, target users, feature scope, and capstone direction.",
    reflection: "The team moved from a broad event-app idea into a clearer AI marketplace concept with measurable technical and user-experience goals.",
  },
  {
    week: "Week 2",
    focus: "Requirements and architecture planning",
    completed: [
      "Mapped functional requirements for customer discovery, organiser event management, AI assistance, and admin review.",
      "Prepared the architecture direction for a Next.js application with API routes and future production services.",
      "Identified service boundaries for Supabase, Stripe, maps, notifications, search, and AI/ML endpoints.",
      "Created the foundation for the data model covering users, events, organisers, recommendations, tickets, and analytics.",
    ],
    deliverables: "Requirement list, architecture notes, domain model, and technical stack plan.",
    reflection: "This week established the system as more than a visual prototype by defining how data, AI, and marketplace workflows would connect.",
  },
  {
    week: "Week 3",
    focus: "Project setup and base application structure",
    completed: [
      "Set up the Next.js project foundation with TypeScript, Tailwind/PostCSS styling, and component-based structure.",
      "Created core folders for app routes, components, libraries, data utilities, Supabase connection, and AI logic.",
      "Implemented shared TypeScript types for events, users, organisers, tickets, analytics, recommendations, and crowd predictions.",
      "Prepared seeded/local data patterns so the app could run before full external service integration.",
    ],
    deliverables: "Working project skeleton, typed domain models, reusable libraries, and local development setup.",
    reflection: "The main achievement was creating a stable technical base that could support rapid UI and feature development without losing structure.",
  },
  {
    week: "Week 4",
    focus: "Customer discovery experience",
    completed: [
      "Built the main EventPlatform interface and customer mode structure.",
      "Implemented customer timeline concepts including recommendations, trending/nearby filters, categories, pricing filters, save and booking actions.",
      "Added event detail patterns for location, schedule, pricing, organiser information, refund policy, and official source information.",
      "Prepared map/profile/messages navigation so the app behaved like a full product surface rather than one isolated page.",
    ],
    deliverables: "Customer-facing event discovery workflow, event detail surface, filters, and core marketplace navigation.",
    reflection: "This week made the product tangible for users by turning the concept into a usable discovery experience.",
  },
  {
    week: "Week 5",
    focus: "AI recommendation and assistant layer",
    completed: [
      "Implemented AI helper logic for event ranking, cold-start behaviour, hybrid recommendation reasoning, and local smart search.",
      "Added e-vento chat assistant behaviour for app help, event discovery questions, organiser planning, and general prompts.",
      "Connected recommendation logic to user profile attributes such as interests, location, saved events, budget, and search history.",
      "Added attendance prediction and organiser assistant patterns to support demand forecasting and event strategy.",
    ],
    deliverables: "Recommendation engine, chat assistant flow, AI ranking reasons, and prediction helper logic.",
    reflection: "The AI layer gave the app its capstone identity by making recommendations explainable and useful for both marketplace sides.",
  },
  {
    week: "Week 6",
    focus: "Organiser cockpit and analytics",
    completed: [
      "Built organiser mode so accounts could switch between customer and organiser workflows.",
      "Created organiser event management concepts including event creation/editing, visibility, pricing, capacity, and refund policy.",
      "Added analytics surfaces for views, clicks, joins, revenue, conversion, demographics, and funnel health.",
      "Integrated demand forecast and operational suggestions to help organisers improve event planning.",
    ],
    deliverables: "Organiser workspace, event management interface, analytics metrics, and AI-assisted planning outputs.",
    reflection: "This week strengthened the two-sided marketplace story by proving organisers also receive actionable value from the platform.",
  },
  {
    week: "Week 7",
    focus: "Persistence, authentication, and social features",
    completed: [
      "Integrated Supabase client boundaries for authentication, profiles, events, friend requests, friendships, messages, and signals.",
      "Added local storage fallback so the app remained usable without production credentials.",
      "Implemented social features including friend requests, friend activity, message state, saved/booked events, and notifications.",
      "Prepared live update channels for social and event-related data where Supabase is available.",
    ],
    deliverables: "Supabase integration plan, auth/profile persistence, social graph scaffolding, and local fallback behaviour.",
    reflection: "The app began to feel like a real network because identity, friends, messages, and user-specific state were connected.",
  },
  {
    week: "Week 8",
    focus: "Live event sources, ticketing, and production boundaries",
    completed: [
      "Added API route structure for events, recommendations, search, chat, tickets, analytics, city events, MIT events, and location utilities.",
      "Prepared city event discovery behaviour using live-source boundaries and fallback handling.",
      "Implemented ticketing scaffolding including free joins, paid checkout boundary, waitlist/refund states, and QR-ready ticket concepts.",
      "Documented external service boundaries for PostgreSQL/Redis, Elasticsearch/OpenSearch, FAISS/Pinecone, Stripe, maps, notifications, and ML evaluation.",
    ],
    deliverables: "API route layer, live-source patterns, ticketing scaffold, and production architecture documentation.",
    reflection: "This week moved the system closer to deployable architecture by clearly separating demo logic from future production integrations.",
  },
  {
    week: "Week 9",
    focus: "User interface polish and product quality",
    completed: [
      "Improved the interface across customer, organiser, chat, admin, profile, messages, and MIT event views.",
      "Added light/dark theme handling and refined visual details for a more complete app experience.",
      "Checked responsive layout behaviour for dense app surfaces such as chat, dashboards, filters, and event lists.",
      "Refined copy, controls, status messages, and empty states so the app felt more polished and presentation-ready.",
    ],
    deliverables: "Polished UI, stronger navigation, improved visual hierarchy, theme support, and presentation-ready product surface.",
    reflection: "The main improvement was product maturity: the app began to look and behave like a complete capstone deliverable.",
  },
  {
    week: "Week 10",
    focus: "Documentation, media assets, and final deliverables",
    completed: [
      "Prepared project implementation and evaluation documentation for Evantor AI.",
      "Created branded visual assets including poster material, logos, video assets, preview frames, and presentation visuals.",
      "Generated a video-style showcase and then replaced the frame-based PowerPoint with a proper native presentation deck.",
      "Refined the presentation narrative around discovery, AI ranking, organiser intelligence, trust, and architecture.",
    ],
    deliverables: "Project report materials, poster assets, MP4 showcase, native PowerPoint presentation, and final narrative structure.",
    reflection: "This week focused on packaging the technical work into clear, professional capstone communication materials.",
  },
  {
    week: "Week 11",
    focus: "Presentation, feedback, and glitch identification",
    completed: [
      "Reserve the week for final presentation practice, slide timing, demonstration flow, and team speaking roles.",
      "Collect lecturer, peer, and group feedback on clarity, usability, design quality, and technical explanation.",
      "Identify glitches during the live demo such as layout issues, broken flows, slow loading, missing data, authentication edge cases, or unclear AI responses.",
      "Prioritise fixes into critical demo blockers, medium-risk usability issues, and post-presentation improvement ideas.",
    ],
    deliverables: "Presentation rehearsal notes, feedback log, glitch list, fix priority matrix, and final improvement plan.",
    reflection: "Week 11 is intentionally reserved for quality assurance through real audience feedback and final bug discovery before submission or demonstration.",
  },
];

function esc(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function rPr({ bold = false, color = C.ink, size = 21 } = {}) {
  return `<w:rPr>${bold ? "<w:b/>" : ""}<w:color w:val="${color}"/><w:sz w:val="${size}"/><w:szCs w:val="${size}"/><w:rFonts w:ascii="Aptos" w:hAnsi="Aptos" w:cs="Aptos"/></w:rPr>`;
}

function run(text, opts = {}) {
  return `<w:r>${rPr(opts)}<w:t xml:space="preserve">${esc(text)}</w:t></w:r>`;
}

function p(text = "", opts = {}) {
  const {
    style,
    align,
    before = 0,
    after = 120,
    line = 260,
    bold = false,
    color = C.ink,
    size = 21,
    runs,
  } = opts;
  const pPr = [
    style ? `<w:pStyle w:val="${style}"/>` : "",
    align ? `<w:jc w:val="${align}"/>` : "",
    `<w:spacing w:before="${before}" w:after="${after}" w:line="${line}" w:lineRule="auto"/>`,
  ].join("");
  const body = runs ? runs.map((item) => run(item.text, item)).join("") : run(text, { bold, color, size });
  return `<w:p><w:pPr>${pPr}</w:pPr>${body}</w:p>`;
}

function bullet(text) {
  return `<w:p><w:pPr><w:spacing w:after="70" w:line="245" w:lineRule="auto"/><w:ind w:left="260" w:hanging="160"/></w:pPr>${run("- ", { color: C.pink, size: 19 })}${run(text, { color: C.slate, size: 19 })}</w:p>`;
}

function pageBreak() {
  return `<w:p><w:r><w:br w:type="page"/></w:r></w:p>`;
}

function cell(content, opts = {}) {
  const { width = 2400, fill = C.white, valign = "center", border = C.line } = opts;
  return `<w:tc><w:tcPr><w:tcW w:w="${width}" w:type="dxa"/><w:shd w:fill="${fill}"/><w:vAlign w:val="${valign}"/><w:tcMar><w:top w:w="130" w:type="dxa"/><w:left w:w="150" w:type="dxa"/><w:bottom w:w="130" w:type="dxa"/><w:right w:w="150" w:type="dxa"/></w:tcMar><w:tcBorders><w:top w:val="single" w:sz="6" w:color="${border}"/><w:left w:val="single" w:sz="6" w:color="${border}"/><w:bottom w:val="single" w:sz="6" w:color="${border}"/><w:right w:val="single" w:sz="6" w:color="${border}"/></w:tcBorders></w:tcPr>${content}</w:tc>`;
}

function table(rows, widths) {
  const grid = widths.map((w) => `<w:gridCol w:w="${w}"/>`).join("");
  const body = rows.map((row) => `<w:tr>${row.join("")}</w:tr>`).join("");
  return `<w:tbl><w:tblPr><w:tblW w:w="${widths.reduce((a, b) => a + b, 0)}" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:jc w:val="center"/><w:tblCellMar><w:top w:w="80" w:type="dxa"/><w:left w:w="100" w:type="dxa"/><w:bottom w:w="80" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${grid}</w:tblGrid>${body}</w:tbl>`;
}

function cover() {
  return [
    p("EVANTOR AI", { align: "center", bold: true, color: C.pink, size: 62, before: 1120, after: 80 }),
    p("Weekly Progress Report", { align: "center", bold: true, color: C.ink, size: 40, after: 60 }),
    p("Capstone Project Development Log | Weeks 1-11", { align: "center", color: C.slate, size: 24, after: 620 }),
    p("Project: Evantor AI - AI-Powered Event Marketplace", { align: "center", bold: true, color: C.ink, size: 23, after: 100 }),
    p("Group members: Paban Chowdhury, Van Tuyen, Jamee Tajrian", { align: "center", color: C.slate, size: 22, after: 100 }),
    p("Coverage: Weeks 1-10 development progress; Week 11 presentation, feedback, and glitch identification", { align: "center", color: C.slate, size: 20, after: 500 }),
    p("Prepared for capstone progress tracking and final presentation preparation.", { align: "center", color: C.muted, size: 19, before: 160, after: 0 }),
    pageBreak(),
  ].join("");
}

function overview() {
  return [
    p("Project Overview", { style: "Heading1" }),
    p("", {
      runs: [
        { text: "Evantor AI ", bold: true, color: C.pink, size: 21 },
        { text: "is a full-stack AI-powered event marketplace where users discover personalised events and organisers manage event planning, analytics, promotion, and demand forecasting from one platform.", color: C.slate, size: 21 },
      ],
    }),
    p("", {
      runs: [
        { text: "Customer experience: ", bold: true, color: C.indigo, size: 21 },
        { text: "Timeline, category filters, saved/booked events, smart search, event detail view, map/profile/messages navigation.", color: C.slate, size: 21 },
      ],
    }),
    p("", {
      runs: [
        { text: "AI features: ", bold: true, color: C.pink, size: 21 },
        { text: "Recommendation ranking, chat assistant, attendance prediction, copy suggestions, event risk checks, and organiser guidance.", color: C.slate, size: 21 },
      ],
    }),
    p("", {
      runs: [
        { text: "Organiser tools: ", bold: true, color: C.orange, size: 21 },
        { text: "Event creation/editing, revenue analytics, funnel metrics, demographics, demand forecast, and operational suggestions.", color: C.slate, size: 21 },
      ],
    }),
    p("", {
      runs: [
        { text: "Service boundaries: ", bold: true, color: C.cyan, size: 21 },
        { text: "Supabase persistence, API routes, Stripe checkout boundary, QR-ready tickets, and production architecture planning.", color: C.slate, size: 21 },
      ],
    }),
    p("Weekly Progress Log", { style: "Heading1", before: 280 }),
    p("The following log summarises the work completed across the capstone timeline. Weeks 1-10 focus on research, design, implementation, testing, and documentation. Week 11 is reserved for presentation delivery, stakeholder feedback, and glitch identification.", { color: C.slate }),
  ].join("");
}

function weekBlock(item, index) {
  return [
    p(`${item.week}: ${item.focus}`, { style: "Heading2", before: index === 1 ? 100 : 260, after: 80 }),
    p("Completed work", { bold: true, color: C.pink, size: 19, after: 70 }),
    item.completed.map(bullet).join(""),
    p("", {
      runs: [
        { text: "Deliverables: ", bold: true, color: C.indigo, size: 19 },
        { text: item.deliverables, color: C.slate, size: 19 },
      ],
      after: 70,
    }),
    p("", {
      runs: [
        { text: "Reflection: ", bold: true, color: C.green, size: 19 },
        { text: item.reflection, color: C.slate, size: 19 },
      ],
      after: 0,
    }),
  ].join("");
}

function summary() {
  const items = [
    ["Technical implementation", "The project evolved from a concept into a working Next.js and TypeScript application with customer, organiser, AI, API, persistence, and ticketing layers."],
    ["AI contribution", "AI was applied to recommendations, chat assistance, demand prediction, organiser strategy, search interpretation, and risk-related decision support."],
    ["Product maturity", "The interface was refined into a capstone-ready experience with multiple modes, theme support, social behaviours, admin review concepts, and polished presentation assets."],
    ["Final readiness", "Week 11 should focus on presentation rehearsal, feedback collection, glitch identification, and prioritised fixes before final demonstration."],
  ];
  return [
    p("Overall Progress Summary", { style: "Heading1", before: 240 }),
    ...items.map(([a, b]) =>
      p("", {
        runs: [
          { text: `${a}: `, bold: true, color: C.pink, size: 21 },
          { text: b, color: C.slate, size: 21 },
        ],
      })
    ),
  ].join("");
}

function documentXml() {
  const body = [
    cover(),
    overview(),
    ...weeks.map((w, i) => {
      const n = i + 1;
      const breakBefore = [4, 8].includes(n) ? pageBreak() : "";
      return breakBefore + weekBlock(w, n);
    }),
    pageBreak(),
    summary(),
    `<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="900" w:right="950" w:bottom="900" w:left="950" w:header="720" w:footer="720" w:gutter="0"/><w:cols w:space="720"/><w:docGrid w:linePitch="360"/></w:sectPr>`,
  ].join("");
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:wpc="http://schemas.microsoft.com/office/word/2010/wordprocessingCanvas" xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:wp14="http://schemas.microsoft.com/office/word/2010/wordprocessingDrawing" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:w10="urn:schemas-microsoft-com:office:word" xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:w14="http://schemas.microsoft.com/office/word/2010/wordml" xmlns:wpg="http://schemas.microsoft.com/office/word/2010/wordprocessingGroup" xmlns:wpi="http://schemas.microsoft.com/office/word/2010/wordprocessingInk" xmlns:wne="http://schemas.microsoft.com/office/word/2006/wordml" xmlns:wps="http://schemas.microsoft.com/office/word/2010/wordprocessingShape" mc:Ignorable="w14 wp14"><w:body>${body}</w:body></w:document>`;
}

function stylesXml() {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Aptos" w:hAnsi="Aptos"/><w:sz w:val="21"/><w:color w:val="${C.ink}"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="260" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>
<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="240" w:after="100"/></w:pPr><w:rPr><w:rFonts w:ascii="Aptos Display" w:hAnsi="Aptos Display"/><w:b/><w:color w:val="${C.ink}"/><w:sz w:val="36"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="200" w:after="80"/></w:pPr><w:rPr><w:rFonts w:ascii="Aptos Display" w:hAnsi="Aptos Display"/><w:b/><w:color w:val="${C.indigo}"/><w:sz w:val="28"/></w:rPr></w:style>
</w:styles>`;
}

async function main() {
  const zip = new JSZip();
  zip.file("[Content_Types].xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/></Types>`);
  zip.folder("_rels").file(".rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/></Relationships>`);
  zip.folder("word").file("document.xml", documentXml());
  zip.folder("word").file("styles.xml", stylesXml());
  zip.folder("word").folder("_rels").file("document.xml.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"/>`);
  zip.folder("docProps").file("core.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>Evantor AI Weekly Progress Report Weeks 1-11</dc:title><dc:creator>Paban Chowdhury, Van Tuyen, Jamee Tajrian</dc:creator><dc:subject>Capstone project weekly progress report</dc:subject><cp:lastModifiedBy>Codex</cp:lastModifiedBy><dcterms:created xsi:type="dcterms:W3CDTF">2026-06-02T00:00:00Z</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">2026-06-02T00:00:00Z</dcterms:modified></cp:coreProperties>`);
  zip.folder("docProps").file("app.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>Codex OpenXML Builder</Application><Company>Evantor AI</Company></Properties>`);
  const data = await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, data);
  console.log(OUT);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
