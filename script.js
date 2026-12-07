const $ = id => document.getElementById(id);
const today = new Date().toLocaleDateString("en-CA");
const STORAGE_KEY = "aurora_hospital_db_v2";
let currentUser = null;
let currentPage = "dashboard";
let modalConfig = null;
let toastTimer;

const roles = {
  admin: {label:"Administrador", pages:["dashboard","patients","appointments","triage","stock","beds","staff","exams","admissions","suppliers","finance","reports","settings"]},
  doctor: {label:"Médico", pages:["dashboard","patients","appointments","exams","admissions"]},
  nurse: {label:"Enfermeiro", pages:["dashboard","patients","triage","beds","admissions"]},
  reception: {label:"Recepção", pages:["dashboard","patients","appointments","admissions"]},
  pharmacy: {label:"Farmacêutico", pages:["dashboard","stock"]}
};
const accounts = [
  {username:"admin",password:"1234",name:"Mariana Alves",role:"admin"},
  {username:"medico",password:"1234",name:"Dr. Rafael Mendes",role:"doctor"},
  {username:"enfermeiro",password:"1234",name:"Juliana Ferreira",role:"nurse"},
  {username:"recepcao",password:"1234",name:"Paulo Henrique",role:"reception"},
  {username:"farmacia",password:"1234",name:"Fernanda Costa",role:"pharmacy"}
];
const pageInfo = {
  dashboard:["Visão geral","GESTÃO DA UNIDADE","Acompanhe o movimento e as atividades do hospital."],
  patients:["Pacientes","CADASTRO E ACOMPANHAMENTO","Consulte e organize os registros administrativos dos pacientes."],
  appointments:["Agendamentos","ORGANIZAÇÃO DA UNIDADE","Gerencie consultas, horários e situação dos atendimentos."],
  triage:["Triagem","ACOLHIMENTO INICIAL","Acompanhe os registros de chegada e a fila de acolhimento."],
  stock:["Estoque e farmácia","GESTÃO DE MATERIAIS","Controle medicamentos, materiais, entradas e saídas."],
  beds:["Leitos","INTERNAÇÃO HOSPITALAR","Acompanhe disponibilidade e ocupação dos leitos."],
  staff:["Funcionários","EQUIPE HOSPITALAR","Gerencie os profissionais e os acessos de demonstração."],
  exams:["Exames","DIAGNÓSTICO E APOIO","Registre solicitações e acompanhe resultados de exames."],
  admissions:["Internações","GESTÃO DE INTERNAÇÕES","Registre admissões, transferências e altas administrativas."],
  suppliers:["Fornecedores e compras","SUPRIMENTOS","Organize fornecedores e pedidos de materiais."],
  finance:["Financeiro","GESTÃO FINANCEIRA","Acompanhe lançamentos demonstrativos e faturamento."],
  reports:["Relatórios","INDICADORES DA UNIDADE","Consulte indicadores e exporte os dados de demonstração."],
  settings:["Configurações","ADMINISTRAÇÃO DO SISTEMA","Informações gerais e ferramentas administrativas."]
};
const navItems = [
  ["dashboard","▦","Visão geral"],["patients","♙","Pacientes"],["appointments","▣","Agendamentos"],
  ["triage","♡","Triagem"],["stock","▤","Estoque e farmácia"],["beds","▥","Leitos"],
  ["staff","♧","Funcionários"],["exams","✚","Exames"],["admissions","▣","Internações"],
  ["suppliers","▧","Fornecedores e compras"],["finance","＄","Financeiro"],["reports","▥","Relatórios"],["settings","⚙","Configurações"]
];
const blankDB = () => ({
  patients:[],appointments:[],triage:[],activities:[],stock:[],beds:[],staff:[],exams:[],admissions:[],suppliers:[],finance:[]
});
function uid(){return (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()+Math.random()));}
function escapeHTML(v=""){return String(v).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function readDB(){
  try { const parsed=JSON.parse(localStorage.getItem(STORAGE_KEY)); return parsed && typeof parsed==="object" ? {...blankDB(),...parsed} : blankDB(); }
  catch{return blankDB();}
}
let db=readDB();
function saveDB(){localStorage.setItem(STORAGE_KEY,JSON.stringify(db));}
function dateBR(d){if(!d)return "—";const [y,m,day]=d.split("-");return `${day}/${m}/${y}`;}
function initials(n=""){return n.trim().split(/\s+/).slice(0,2).map(x=>x[0]||"").join("").toUpperCase();}
function money(v){return Number(v||0).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});}
function statusClass(s=""){return "status-"+String(s).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replaceAll(" ","-");}
function toast(msg){$("toast").textContent=msg;$("toast").classList.add("show");clearTimeout(toastTimer);toastTimer=setTimeout(()=>$("toast").classList.remove("show"),2600);}
function logActivity(title,detail){db.activities.unshift({id:uid(),title,detail,time:new Date().toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"}),date:today});db.activities=db.activities.slice(0,30);saveDB();}
function can(page){return !!currentUser && roles[currentUser.role].pages.includes(page);}
function requirePage(page){if(!can(page)){toast("Seu perfil não tem permissão para acessar esta área.");return false;}return true;}
function patientName(id){return db.patients.find(p=>p.id===id)?.name||"Paciente removido";}
function renderNav(){
  $("navMenu").innerHTML=navItems.filter(([key])=>can(key)).map(([key,icon,label])=>`
    <button class="nav-item ${currentPage===key?"active":""}" data-page="${key}">
      <span class="nav-icon">${icon}</span>${label}
      ${key==="patients"?`<b>${db.patients.length}</b>`:""}
    </button>`).join("");
}
function go(page){
  if(!requirePage(page))return;
  currentPage=page;$("sidebar").classList.remove("open");render();
}
function pageHeading(page,action=""){
  const [title,eyebrow,description]=pageInfo[page];
  return `<div class="page-heading"><div><div class="eyebrow">${eyebrow}</div><h1>${title}</h1><p>${description}</p></div>${action}</div>`;
}
function button(label,action,cls="primary-button"){return `<button class="${cls}" data-action="${action}">${label}</button>`;}
function stat(label,value,desc,icon,color){return `<article class="stat-card"><div class="stat-top"><span>${label}</span><span class="stat-icon ${color}">${icon}</span></div><strong>${value}</strong><small>${desc}</small></article>`;}
function panel(title,subtitle,content,extra=""){return `<section class="panel"><div class="panel-heading"><div><h2>${title}</h2>${subtitle?`<p>${subtitle}</p>`:""}</div>${extra}</div>${content}</section>`;}
function table(headers,rows,empty="Nenhum registro encontrado."){return `<div class="table-wrap"><table><thead><tr>${headers.map(h=>`<th>${h}</th>`).join("")}</tr></thead><tbody>${rows||""}</tbody></table></div>${rows?"":`<div class="empty-state" style="display:block">${empty}</div>`}`;}
function personCell(name,sub=""){return `<div class="patient-cell"><div class="patient-initial">${escapeHTML(initials(name))}</div><div><strong>${escapeHTML(name)}</strong>${sub?`<small>${escapeHTML(sub)}</small>`:""}</div></div>`;}
function statusBadge(s){return `<span class="status ${statusClass(s)}">${escapeHTML(s||"—")}</span>`;}
function actionButtons(type,id){return `<button class="row-actions" data-edit="${type}" data-id="${id}" title="Editar">✎</button><button class="row-actions" data-delete="${type}" data-id="${id}" title="Excluir">×</button>`;}
function searchToolbar(placeholder,filterId="",filterOptions=[]){return `<div class="toolbar"><div class="search-box"><span>⌕</span><input id="tableSearch" placeholder="${placeholder}"></div>${filterId?`<select id="${filterId}">${filterOptions.map(o=>`<option value="${o[0]}">${o[1]}</option>`).join("")}</select>`:""}</div>`;}

function dashboardPage(){
  const todays=db.appointments.filter(a=>a.date===today);
  const visibleAppointments=currentUser.role==="doctor"?todays.filter(a=>a.doctor.toLowerCase().includes(currentUser.name.toLowerCase().replace("dr. ",""))||a.doctor===currentUser.name):todays;
  const visiblePatients=currentUser.role==="doctor"?db.patients.filter(p=>db.appointments.some(a=>a.patientId===p.id&&a.doctor===currentUser.name)):db.patients;
  const stockAlerts=db.stock.filter(x=>Number(x.quantity)<=Number(x.minimum));
  const openTriage=db.triage.length;
  const done=db.appointments.filter(a=>a.status==="Concluído").length;
  const stats=[
    stat("Pacientes cadastrados",visiblePatients.length,"Registros disponíveis no seu perfil","♙","teal"),
    stat("Consultas hoje",visibleAppointments.length,"Agendamentos para hoje","▣","blue"),
    stat("Em triagem",currentUser.role==="doctor"?"—":openTriage,"Registros aguardando","♡","orange"),
    stat("Atendimentos concluídos",done,"Consultas finalizadas","✓","purple")
  ].join("");
  const rows=visibleAppointments.slice().sort((a,b)=>a.time.localeCompare(b.time)).slice(0,6).map(a=>`<tr><td>${personCell(patientName(a.patientId))}</td><td>${escapeHTML(a.specialty)}</td><td>${escapeHTML(a.doctor)}</td><td>${escapeHTML(a.time)}</td><td>${statusBadge(a.status)}</td></tr>`).join("");
  const activity=db.activities.slice(0,4).map(a=>`<div class="activity-item"><i class="activity-dot"></i><div><strong>${escapeHTML(a.title)}</strong><small>${escapeHTML(a.detail)} · ${escapeHTML(a.time)}</small></div></div>`).join("");
  const shortcuts=[["patients","＋","Cadastrar paciente","Adicionar ou atualizar cadastro"],["appointments","▣","Novo agendamento","Organizar uma consulta"],["triage","♡","Abrir triagem","Visualizar fila de acolhimento"],["stock","▤","Consultar estoque","Ver materiais e medicamentos"]].filter(x=>can(x[0]));
  return `${pageHeading("dashboard",can("patients")?button("＋ Novo paciente","new-patient"):"")}
    <div class="stats-grid">${stats}</div>
    <div class="dashboard-grid">
      ${panel("Agenda do dia","Atendimentos programados para hoje",table(["PACIENTE","ESPECIALIDADE","PROFISSIONAL","HORÁRIO","STATUS"],rows,"Nenhum atendimento programado para hoje."),button("Ver agenda →","go-appointments","text-button"))}
      <section class="panel quick-panel"><div class="panel-heading"><div><h2>Acesso rápido</h2><p>Atalhos disponíveis para seu perfil</p></div></div>
        ${shortcuts.map(s=>`<button class="quick-action" data-action="go-${s[0]}"><span class="quick-icon teal">${s[1]}</span><span><strong>${s[2]}</strong><small>${s[3]}</small></span><b>→</b></button>`).join("")}
      </section>
    </div>
    <div class="dashboard-grid">
      ${panel("Atividade recente","Últimas movimentações do sistema",`<div class="activity-list">${activity||'<p class="muted-note">As atividades aparecerão aqui.</p>'}</div>`)}
      ${panel("Atenção operacional","Indicadores de acompanhamento",`<div class="info-grid one-col">
        <div class="info-tile"><span>Itens de estoque no limite</span><strong>${stockAlerts.length}</strong></div>
        <div class="info-tile"><span>Leitos disponíveis</span><strong>${db.beds.filter(b=>b.status==="Disponível").length}</strong></div>
        <div class="info-tile"><span>Internações ativas</span><strong>${db.admissions.filter(a=>a.status==="Internado").length}</strong></div>
      </div>`)}
    </div>
    <p class="disclaimer">Ambiente demonstrativo · Utilize somente dados fictícios. Não indicado para atendimento clínico real.</p>`;
}

function patientsPage(){
  let list=db.patients;
  if(currentUser.role==="doctor")list=list.filter(p=>db.appointments.some(a=>a.patientId===p.id&&a.doctor===currentUser.name));
  const rows=list.map(p=>`<tr><td>${personCell(p.name,p.email||"Sem e-mail")}</td><td>${escapeHTML(p.cpf)}</td><td>${escapeHTML(p.phone)}</td><td>${dateBR(p.birth)}</td><td>${statusBadge(p.status)}</td><td>${currentUser.role==="doctor"?"—":actionButtons("patients",p.id)}</td></tr>`).join("");
  return `${pageHeading("patients",can("reception")||currentUser.role==="admin"?button("＋ Cadastrar paciente","new-patient"):"")}
    <section class="panel">${searchToolbar("Buscar por nome, CPF ou telefone...","patientStatusFilter",[["all","Todos os status"],["Ativo","Ativos"],["Inativo","Inativos"]])}
    <div id="patientTable">${table(["PACIENTE","CPF","TELEFONE","NASCIMENTO","STATUS","AÇÕES"],rows)}</div></section>`;
}
function appointmentsPage(){
  let list=db.appointments;
  if(currentUser.role==="doctor")list=list.filter(a=>a.doctor===currentUser.name);
  const rows=list.slice().sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time)).map(a=>`<tr><td>${personCell(patientName(a.patientId))}</td><td>${escapeHTML(a.specialty)}</td><td>${escapeHTML(a.doctor)}</td><td>${dateBR(a.date)} · ${escapeHTML(a.time)}</td><td>${statusBadge(a.status)}</td><td><select class="status-select" data-status-id="${a.id}">${["Agendado","Em atendimento","Concluído","Cancelado"].map(s=>`<option ${s===a.status?"selected":""}>${s}</option>`).join("")}</select></td><td>${currentUser.role==="admin"||currentUser.role==="reception"?actionButtons("appointments",a.id):"—"}</td></tr>`).join("");
  return `${pageHeading("appointments",button("＋ Novo agendamento","new-appointment"))}<section class="panel">${searchToolbar("Buscar paciente, médico ou especialidade...","appointmentFilter",[["all","Todos os status"],["Agendado","Agendados"],["Em atendimento","Em atendimento"],["Concluído","Concluídos"],["Cancelado","Cancelados"]])}<div id="appointmentTable">${table(["PACIENTE","ESPECIALIDADE","PROFISSIONAL","DATA / HORA","STATUS","ATUALIZAR","AÇÕES"],rows)}</div></section>`;
}
function triagePage(){
  const rows=db.triage.map(t=>`<div class="triage-row"><i class="triage-priority ${t.priority.toLowerCase()}"></i><div class="triage-info"><strong>${escapeHTML(patientName(t.patientId))}</strong><small>Chegada: ${escapeHTML(t.time)} · Prioridade informada: ${escapeHTML(t.priority)} · ${escapeHTML(t.note||"Sem observação")}</small></div><button data-finish-triage="${t.id}">Finalizar registro</button></div>`).join("");
  return `${pageHeading("triage",button("＋ Registrar chegada","new-triage"))}<div class="notice"><strong>Importante:</strong> esta área é demonstrativa. A classificação de risco e decisões clínicas devem ser realizadas por profissionais habilitados.</div>${panel("Pacientes aguardando","Registros de chegada ainda não finalizados",`<div class="triage-list">${rows||'<div class="empty-state" style="display:block">Não há pacientes aguardando.</div>'}</div>`)}`;
}
function stockPage(){
  const rows=db.stock.map(x=>`<tr><td>${escapeHTML(x.name)}</td><td>${escapeHTML(x.category)}</td><td>${escapeHTML(x.quantity)} ${escapeHTML(x.unit)}</td><td>${escapeHTML(x.minimum)}</td><td>${statusBadge(Number(x.quantity)<=Number(x.minimum)?"Baixo":"Disponível")}</td><td>${actionButtons("stock",x.id)} <button class="row-actions" data-stock-move="${x.id}" title="Movimentar">↕</button></td></tr>`).join("");
  const alerts=db.stock.filter(x=>Number(x.quantity)<=Number(x.minimum)).length;
  return `${pageHeading("stock",button("＋ Cadastrar item","new-stock"))}<div class="stats-grid">${stat("Itens cadastrados",db.stock.length,"Produtos no estoque","▤","teal")}${stat("Itens abaixo do mínimo",alerts,"Precisam de reposição","!","orange")}${stat("Movimentações registradas",db.activities.filter(a=>a.title.includes("estoque")).length,"Atividades recentes","↕","blue")}</div>${panel("Controle de estoque","Medicamentos, materiais e insumos",table(["ITEM","CATEGORIA","QUANTIDADE","MÍNIMO","SITUAÇÃO","AÇÕES"],rows))}`;
}
function bedsPage(){
  const rows=db.beds.map(b=>`<tr><td>${escapeHTML(b.code)}</td><td>${escapeHTML(b.sector)}</td><td>${escapeHTML(b.type)}</td><td>${escapeHTML(b.patient||"—")}</td><td>${statusBadge(b.status)}</td><td>${actionButtons("beds",b.id)} <button class="row-actions" data-bed-toggle="${b.id}" title="Ocupar/liberar">↔</button></td></tr>`).join("");
  return `${pageHeading("beds",button("＋ Cadastrar leito","new-bed"))}<div class="stats-grid">${stat("Total de leitos",db.beds.length,"Cadastrados","▥","blue")}${stat("Disponíveis",db.beds.filter(b=>b.status==="Disponível").length,"Prontos para ocupação","✓","teal")}${stat("Ocupados",db.beds.filter(b=>b.status==="Ocupado").length,"Em utilização","＋","orange")}${stat("Em manutenção",db.beds.filter(b=>b.status==="Manutenção").length,"Indisponíveis","⚙","purple")}</div>${panel("Mapa de leitos","Situação administrativa dos leitos",table(["LEITO","SETOR","TIPO","PACIENTE","STATUS","AÇÕES"],rows))}`;
}
function staffPage(){
  const rows=db.staff.map(s=>`<tr><td>${personCell(s.name,s.username)}</td><td>${escapeHTML(roles[s.role]?.label||s.role)}</td><td>${escapeHTML(s.specialty||"—")}</td><td>${escapeHTML(s.phone||"—")}</td><td>${statusBadge(s.status||"Ativo")}</td><td>${actionButtons("staff",s.id)}</td></tr>`).join("");
  return `${pageHeading("staff",button("＋ Cadastrar funcionário","new-staff"))}<div class="notice">As contas de demonstração fixas são admin, medico, enfermeiro, recepcao e farmacia (senha 1234). Funcionários cadastrados aqui recebem acesso local demonstrativo.</div>${panel("Equipe hospitalar","Cadastro de profissionais e colaboradores",table(["FUNCIONÁRIO","PERFIL","ESPECIALIDADE / SETOR","TELEFONE","STATUS","AÇÕES"],rows))}`;
}
function examsPage(){
  const rows=db.exams.map(x=>`<tr><td>${personCell(patientName(x.patientId))}</td><td>${escapeHTML(x.exam)}</td><td>${escapeHTML(x.requester)}</td><td>${dateBR(x.date)}</td><td>${statusBadge(x.status)}</td><td>${escapeHTML(x.result||"Aguardando")}</td><td>${actionButtons("exams",x.id)}</td></tr>`).join("");
  return `${pageHeading("exams",button("＋ Registrar exame","new-exam"))}${panel("Exames e resultados","Acompanhamento administrativo de solicitações",table(["PACIENTE","EXAME","SOLICITANTE","DATA","STATUS","RESULTADO / OBS.","AÇÕES"],rows))}`;
}
function admissionsPage(){
  const rows=db.admissions.map(a=>`<tr><td>${personCell(patientName(a.patientId))}</td><td>${escapeHTML(a.sector)}</td><td>${escapeHTML(a.bed||"—")}</td><td>${dateBR(a.entry)}</td><td>${dateBR(a.discharge)}</td><td>${statusBadge(a.status)}</td><td>${actionButtons("admissions",a.id)}</td></tr>`).join("");
  return `${pageHeading("admissions",button("＋ Nova internação","new-admission"))}<div class="stats-grid">${stat("Internações ativas",db.admissions.filter(a=>a.status==="Internado").length,"Pacientes internados","▣","blue")}${stat("Altas registradas",db.admissions.filter(a=>a.status==="Alta").length,"Registros finalizados","✓","teal")}${stat("Leitos disponíveis",db.beds.filter(b=>b.status==="Disponível").length,"Disponibilidade atual","▥","purple")}</div>${panel("Internações e altas","Registros administrativos de entrada e saída",table(["PACIENTE","SETOR","LEITO","ENTRADA","ALTA","STATUS","AÇÕES"],rows))}`;
}
function suppliersPage(){
  const rows=db.suppliers.map(s=>`<tr><td>${escapeHTML(s.name)}</td><td>${escapeHTML(s.contact||"—")}</td><td>${escapeHTML(s.phone||"—")}</td><td>${escapeHTML(s.email||"—")}</td><td>${escapeHTML(s.category||"—")}</td><td>${actionButtons("suppliers",s.id)}</td></tr>`).join("");
  return `${pageHeading("suppliers",button("＋ Novo fornecedor","new-supplier"))}${panel("Fornecedores cadastrados","Contatos e categorias de fornecimento",table(["FORNECEDOR","CONTATO","TELEFONE","E-MAIL","CATEGORIA","AÇÕES"],rows))}`;
}
function financePage(){
  const total=db.finance.reduce((sum,f)=>sum+(Number(f.value)||0)*(f.type==="Despesa"?-1:1),0);
  const rows=db.finance.map(f=>`<tr><td>${dateBR(f.date)}</td><td>${escapeHTML(f.description)}</td><td>${escapeHTML(f.category)}</td><td>${escapeHTML(f.type)}</td><td>${money(f.value)}</td><td>${statusBadge(f.status)}</td><td>${actionButtons("finance",f.id)}</td></tr>`).join("");
  return `${pageHeading("finance",button("＋ Novo lançamento","new-finance"))}<div class="stats-grid">${stat("Saldo demonstrativo",money(total),"Receitas menos despesas","＄","teal")}${stat("Receitas",money(db.finance.filter(f=>f.type==="Receita").reduce((s,f)=>s+Number(f.value||0),0)),"Lançamentos cadastrados","↗","blue")}${stat("Despesas",money(db.finance.filter(f=>f.type==="Despesa").reduce((s,f)=>s+Number(f.value||0),0)),"Lançamentos cadastrados","↘","orange")}</div>${panel("Lançamentos financeiros","Valores fictícios para demonstração",table(["DATA","DESCRIÇÃO","CATEGORIA","TIPO","VALOR","STATUS","AÇÕES"],rows))}`;
}
function reportsPage(){
  const statuses=["Agendado","Em atendimento","Concluído","Cancelado"];
  const max=Math.max(1,...statuses.map(s=>db.appointments.filter(a=>a.status===s).length));
  const bars=statuses.map(s=>{const n=db.appointments.filter(a=>a.status===s).length;return `<div class="bar-line"><span>${s}</span><div class="bar-track"><div class="bar-fill" style="width:${n/max*100}%"></div></div><strong>${n}</strong></div>`;}).join("");
  return `${pageHeading("reports",button("⇩ Exportar dados JSON","export"))}<div class="stats-grid">${stat("Pacientes",db.patients.length,"Cadastros armazenados","♙","teal")}${stat("Agendamentos",db.appointments.length,"Todos os registros","▣","blue")}${stat("Exames",db.exams.length,"Solicitações registradas","✚","purple")}${stat("Funcionários",db.staff.length+accounts.length,"Contas de demonstração","♧","orange")}</div>${panel("Status dos agendamentos","Distribuição dos registros cadastrados",`<div class="report-bars">${bars}</div>`)}<div class="panel" style="margin-top:15px"><h2>Exportação e segurança</h2><p class="muted-note">Exporte uma cópia dos dados locais em JSON. Este protótipo não substitui um sistema hospitalar real.</p><div style="margin-top:15px;display:flex;gap:8px;flex-wrap:wrap"><button class="primary-button" data-action="export">Exportar JSON</button><button class="outline-button" data-action="print">Imprimir relatório</button></div></div>`;
}
function settingsPage(){
  return `${pageHeading("settings")}<div class="dashboard-grid">${panel("Identificação da unidade","Informações institucionais da demonstração",`<div class="info-grid one-col"><div class="info-tile"><span>Nome</span><strong>Hospital Santa Aurora</strong></div><div class="info-tile"><span>Localidade</span><strong>Belo Horizonte - MG</strong></div><div class="info-tile"><span>Ambiente</span><strong>Protótipo acadêmico</strong></div></div>`)}${panel("Ferramentas administrativas","Ações sobre os dados armazenados",`<p class="muted-note" style="text-align:left;margin:0">Os dados ficam salvos no armazenamento local deste navegador.</p><div style="display:grid;gap:9px;margin-top:15px"><button class="primary-button" data-action="export">Exportar todos os dados</button><button class="outline-button" data-action="reset">Restaurar dados de demonstração</button></div>`)}</div><div class="notice">Aviso: login e permissões são simulações feitas no navegador. Não utilize informações reais, dados pessoais ou prontuários de pacientes.</div>`;
}
function render(){
  if(!currentUser)return;
  renderNav();
  const [title]=pageInfo[currentPage];
  $("breadcrumbCurrent").textContent=title;
  const renderers={dashboard:dashboardPage,patients:patientsPage,appointments:appointmentsPage,triage:triagePage,stock:stockPage,beds:bedsPage,staff:staffPage,exams:examsPage,admissions:admissionsPage,suppliers:suppliersPage,finance:financePage,reports:reportsPage,settings:settingsPage};
  $("pageHost").innerHTML=(renderers[currentPage]||dashboardPage)();
}

const field=(name,label,type="text",opts={})=>({name,label,type,...opts});
const configs={
  patients:{title:"Cadastrar paciente",fields:[field("name","Nome completo","text",{required:true}),field("cpf","CPF","text",{required:true}),field("phone","Telefone","text",{required:true}),field("birth","Data de nascimento","date",{required:true}),field("email","E-mail","email"),field("gender","Gênero","select",{options:["Não informado","Feminino","Masculino","Outro"]}),field("status","Status","select",{options:["Ativo","Inativo"]}),field("notes","Observações administrativas","textarea",{full:true})]},
  appointments:{title:"Novo agendamento",fields:[field("patientId","Paciente","selectPatients",{required:true}),field("specialty","Especialidade","select",{required:true,options:["Clínica geral","Pediatria","Cardiologia","Ortopedia","Dermatologia","Ginecologia","Oftalmologia","Enfermagem","Neurologia","Psiquiatria"]}),field("doctor","Profissional responsável","text",{required:true}),field("date","Data","date",{required:true,value:today}),field("time","Horário","time",{required:true}),field("notes","Observação administrativa","textarea",{full:true})]},
  triage:{title:"Registrar chegada",fields:[field("patientId","Paciente","selectPatients",{required:true}),field("priority","Prioridade informada","select",{options:["Baixa","Moderada","Alta"]}),field("note","Observação","text",{full:true})]},
  stock:{title:"Cadastrar item no estoque",fields:[field("name","Nome do item","text",{required:true}),field("category","Categoria","select",{options:["Medicamento","Material hospitalar","EPI","Limpeza","Outros"]}),field("quantity","Quantidade atual","number",{required:true}),field("unit","Unidade","select",{options:["unidades","caixas","frascos","pacotes","litros"]}),field("minimum","Quantidade mínima","number",{required:true})]},
  beds:{title:"Cadastrar leito",fields:[field("code","Identificação do leito","text",{required:true}),field("sector","Setor","select",{options:["Clínica médica","UTI","Pediatria","Maternidade","Cirúrgico","Observação"]}),field("type","Tipo","select",{options:["Comum","UTI","Isolamento","Pediátrico"]}),field("status","Situação","select",{options:["Disponível","Ocupado","Manutenção"]}),field("patient","Paciente (se ocupado)","text")]},
  staff:{title:"Cadastrar funcionário",fields:[field("name","Nome completo","text",{required:true}),field("username","Usuário de acesso","text",{required:true}),field("password","Senha inicial","password",{required:true}),field("role","Perfil","select",{options:["doctor","nurse","reception","pharmacy"].map(x=>({value:x,label:roles[x].label}))}),field("specialty","Especialidade / setor","text"),field("phone","Telefone","text"),field("status","Status","select",{options:["Ativo","Inativo"]})]},
  exams:{title:"Registrar exame",fields:[field("patientId","Paciente","selectPatients",{required:true}),field("exam","Nome do exame","text",{required:true}),field("requester","Profissional solicitante","text",{required:true}),field("date","Data da solicitação","date",{required:true,value:today}),field("status","Status","select",{options:["Solicitado","Em análise","Concluído","Cancelado"]}),field("result","Resultado / observação administrativa","textarea",{full:true})]},
  admissions:{title:"Nova internação",fields:[field("patientId","Paciente","selectPatients",{required:true}),field("sector","Setor","select",{options:["Clínica médica","UTI","Pediatria","Maternidade","Cirúrgico","Observação"]}),field("bed","Leito","text"),field("entry","Data de entrada","date",{required:true,value:today}),field("discharge","Data de alta","date"),field("status","Situação","select",{options:["Internado","Alta","Transferido"]})]},
  suppliers:{title:"Cadastrar fornecedor",fields:[field("name","Nome da empresa","text",{required:true}),field("contact","Pessoa de contato","text"),field("phone","Telefone","text"),field("email","E-mail","email"),field("category","Categoria fornecida","text")]},
  finance:{title:"Novo lançamento financeiro",fields:[field("description","Descrição","text",{required:true}),field("category","Categoria","select",{options:["Consulta","Exame","Internação","Materiais","Medicamentos","Serviços","Outros"]}),field("type","Tipo","select",{options:["Receita","Despesa"]}),field("value","Valor (R$)","number",{required:true}),field("date","Data","date",{required:true,value:today}),field("status","Status","select",{options:["Pendente","Quitado"]})]}
};
function openForm(type,id=null){
  const config=configs[type];if(!config)return;
  if(type==="patients"&&currentUser.role==="doctor"){toast("Seu perfil não pode alterar cadastros.");return;}
  modalConfig={type,id};
  const existing=id?db[type].find(x=>x.id===id):null;
  $("modalTitle").textContent=existing?`Editar ${config.title.toLowerCase().replace("cadastrar ","")}`:config.title;
  $("modalFields").innerHTML=config.fields.map(f=>{
    const value=existing?.[f.name]??f.value??"";
    const cls=f.full?"full":"";
    if(f.type==="textarea")return `<label class="${cls}">${f.label}<textarea name="${f.name}" rows="3" ${f.required?"required":""}>${escapeHTML(value)}</textarea></label>`;
    if(f.type==="selectPatients")return `<label class="${cls}">${f.label}<select name="${f.name}" ${f.required?"required":""}><option value="">Selecione</option>${db.patients.filter(p=>p.status==="Ativo").map(p=>`<option value="${p.id}" ${value===p.id?"selected":""}>${escapeHTML(p.name)}</option>`).join("")}</select></label>`;
    if(f.type==="select"){const opts=f.options.map(o=>typeof o==="string"?{value:o,label:o}:o);return `<label class="${cls}">${f.label}<select name="${f.name}" ${f.required?"required":""}>${opts.map(o=>`<option value="${escapeHTML(o.value)}" ${value===o.value?"selected":""}>${escapeHTML(o.label)}</option>`).join("")}</select></label>`;}
    return `<label class="${cls}">${f.label}<input name="${f.name}" type="${f.type}" value="${escapeHTML(value)}" ${f.required?"required":""} ${f.type==="number"?'min="0" step="any"':""}></label>`;
  }).join("");
  $("modalBackdrop").classList.add("show");
}
function closeModal(){$("modalBackdrop").classList.remove("show");$("dynamicForm").reset();modalConfig=null;}
function saveForm(e){
  e.preventDefault();if(!modalConfig)return;
  const {type,id}=modalConfig;const formData=Object.fromEntries(new FormData(e.currentTarget).entries());
  if(type==="patients"){
    const cpf=(formData.cpf||"").replace(/\D/g,"");
    if(cpf.length!==11){toast("Informe um CPF com 11 números.");return;}
    if(db.patients.some(p=>(p.cpf||"").replace(/\D/g,"")===cpf&&p.id!==id)){toast("Já existe um cadastro com este CPF.");return;}
    formData.cpf=cpf.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/,"$1.$2.$3-$4");
  }
  if(type==="staff"&&db.staff.some(s=>s.username===formData.username&&s.id!==id)){toast("Este nome de usuário já está cadastrado.");return;}
  if(type==="stock"||type==="finance"){if(Number(formData.quantity??formData.value)<0){toast("Informe um valor válido.");return;}}
  const record={...(id?db[type].find(x=>x.id===id):{}),...formData,id:id||uid()};
  if(type==="triage")record.time=new Date().toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"});
  if(type==="appointments"&&!record.status)record.status="Agendado";
  if(type==="exams"&&!record.status)record.status="Solicitado";
  if(type==="beds"&&!record.status)record.status="Disponível";
  if(type==="staff"&&!record.status)record.status="Ativo";
  if(type==="admissions"&&!record.status)record.status="Internado";
  if(id)db[type]=db[type].map(x=>x.id===id?record:x);else db[type].push(record);
  if(type==="admissions"&&record.bed){const bed=db.beds.find(b=>b.code===record.bed);if(bed){bed.status=record.status==="Internado"?"Ocupado":"Disponível";bed.patient=record.status==="Internado"?patientName(record.patientId):"";}}
  logActivity(id?"Registro atualizado":`Novo registro: ${type}`,type==="patients"?record.name:type==="appointments"?patientName(record.patientId):record.name||record.description||record.exam||"Registro salvo");
  saveDB();closeModal();render();toast("Informações salvas com sucesso.");
}
function deleteRecord(type,id){
  if(type==="staff"&&accounts.some(a=>a.username===db.staff.find(s=>s.id===id)?.username)){toast("Conta protegida.");return;}
  if(!confirm("Deseja realmente excluir este registro?"))return;
  db[type]=db[type].filter(x=>x.id!==id);saveDB();logActivity("Registro excluído",type);render();toast("Registro excluído.");
}
function exportJSON(){
  const payload={hospital:"Hospital Santa Aurora",localidade:"Belo Horizonte - MG",exportadoEm:new Date().toISOString(),aviso:"Dados fictícios para demonstração. Não utilizar como prontuário real.",...db};
  const blob=new Blob([JSON.stringify(payload,null,2)],{type:"application/json"});
  const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download="aurora-dados-demonstracao.json";a.click();URL.revokeObjectURL(url);toast("Arquivo JSON exportado.");
}
function seedIfEmpty(){
  if(localStorage.getItem(STORAGE_KEY))return;
  // Migra os cadastros da primeira versão do Aurora para a estrutura ampliada.
  try {
    const oldPatients=JSON.parse(localStorage.getItem("aurora_patients")||"[]");
    const oldAppointments=JSON.parse(localStorage.getItem("aurora_appointments")||"[]");
    const oldTriage=JSON.parse(localStorage.getItem("aurora_triage")||"[]");
    const oldActivities=JSON.parse(localStorage.getItem("aurora_activities")||"[]");
    if(oldPatients.length||oldAppointments.length||oldTriage.length||oldActivities.length){
      db.patients=oldPatients.map(p=>({...p,id:p.id||uid(),status:p.status||"Ativo"}));
      db.appointments=oldAppointments.map(a=>({...a,id:a.id||uid(),status:a.status||"Agendado"}));
      db.triage=oldTriage.map(t=>({...t,id:t.id||uid()}));
      db.activities=oldActivities;
      saveDB();
      return;
    }
  } catch(error) { /* Se os dados antigos estiverem inválidos, inicia a demonstração. */ }
  const p1={id:uid(),name:"Helena Martins",cpf:"123.456.789-01",phone:"(31) 98888-1201",birth:"1988-04-12",email:"helena@email.com",gender:"Feminino",status:"Ativo"};
  const p2={id:uid(),name:"Rafael Costa",cpf:"234.567.890-12",phone:"(31) 97777-2302",birth:"1992-09-23",email:"rafael@email.com",gender:"Masculino",status:"Ativo"};
  const p3={id:uid(),name:"Beatriz Almeida",cpf:"345.678.901-23",phone:"(31) 96666-3403",birth:"2001-01-08",email:"beatriz@email.com",gender:"Feminino",status:"Ativo"};
  db.patients=[p1,p2,p3];
  db.appointments=[
    {id:uid(),patientId:p1.id,specialty:"Cardiologia",doctor:"Dr. Rafael Mendes",date:today,time:"09:00",status:"Agendado"},
    {id:uid(),patientId:p2.id,specialty:"Clínica geral",doctor:"Dr. Rafael Mendes",date:today,time:"10:30",status:"Em atendimento"},
    {id:uid(),patientId:p3.id,specialty:"Pediatria",doctor:"Dra. Camila Souza",date:today,time:"13:00",status:"Concluído"}
  ];
  db.triage=[{id:uid(),patientId:p2.id,priority:"Baixa",note:"Aguardando acolhimento",time:"08:45"}];
  db.stock=[
    {id:uid(),name:"Luvas descartáveis",category:"EPI",quantity:120,unit:"caixas",minimum:20},
    {id:uid(),name:"Soro fisiológico 0,9%",category:"Medicamento",quantity:45,unit:"frascos",minimum:15},
    {id:uid(),name:"Máscaras cirúrgicas",category:"EPI",quantity:12,unit:"caixas",minimum:20}
  ];
  db.beds=[
    {id:uid(),code:"A-101",sector:"Clínica médica",type:"Comum",status:"Disponível",patient:""},
    {id:uid(),code:"A-102",sector:"Clínica médica",type:"Comum",status:"Ocupado",patient:"Paciente fictício"},
    {id:uid(),code:"UTI-01",sector:"UTI",type:"UTI",status:"Disponível",patient:""}
  ];
  db.staff=[
    {id:uid(),name:"Dr. Rafael Mendes",username:"medico",role:"doctor",specialty:"Clínica geral",phone:"(31) 90000-0001",status:"Ativo"},
    {id:uid(),name:"Juliana Ferreira",username:"enfermeiro",role:"nurse",specialty:"Enfermagem",phone:"(31) 90000-0002",status:"Ativo"},
    {id:uid(),name:"Paulo Henrique",username:"recepcao",role:"reception",specialty:"Recepção",phone:"(31) 90000-0003",status:"Ativo"},
    {id:uid(),name:"Fernanda Costa",username:"farmacia",role:"pharmacy",specialty:"Farmácia",phone:"(31) 90000-0004",status:"Ativo"}
  ];
  db.exams=[{id:uid(),patientId:p1.id,exam:"Hemograma completo",requester:"Dr. Rafael Mendes",date:today,status:"Solicitado",result:"Aguardando resultado"}];
  db.admissions=[{id:uid(),patientId:p2.id,sector:"Clínica médica",bed:"A-102",entry:today,discharge:"",status:"Internado"}];
  db.suppliers=[{id:uid(),name:"Distribuidora Saúde Minas",contact:"Carlos",phone:"(31) 3333-0000",email:"contato@exemplo.com",category:"Materiais hospitalares"}];
  db.finance=[{id:uid(),description:"Serviço administrativo demonstrativo",category:"Serviços",type:"Receita",value:1500,date:today,status:"Pendente"}];
  db.activities=[{id:uid(),title:"Ambiente de demonstração iniciado",detail:"Dados fictícios carregados",time:"08:00",date:today}];
  saveDB();
}
function login(e){
  e.preventDefault();const username=$("loginUser").value.trim();const password=$("loginPassword").value;
  let account=accounts.find(a=>a.username===username&&a.password===password);
  if(!account){const staff=db.staff.find(s=>s.username===username&&s.password===password&&s.status!=="Inativo");if(staff)account={username:staff.username,password:staff.password,name:staff.name,role:staff.role};}
  if(!account){$("loginError").textContent="Usuário ou senha incorretos.";return;}
  currentUser=account;$("loginError").textContent="";$("loginScreen").classList.add("hidden");$("appShell").classList.remove("hidden");
  $("profileName").textContent=currentUser.name;$("profileRole").textContent=roles[currentUser.role].label;
  $("profileAvatar").textContent=initials(currentUser.name);$("topAvatar").textContent=initials(currentUser.name);
  currentPage="dashboard";render();toast(`Bem-vindo(a), ${currentUser.name}.`);
}
function logout(){currentUser=null;$("appShell").classList.add("hidden");$("loginScreen").classList.remove("hidden");$("loginForm").reset();}

document.addEventListener("click",e=>{
  const navButton=e.target.closest("[data-page]");if(navButton){go(navButton.dataset.page);return;}
  const action=e.target.closest("[data-action]")?.dataset.action;
  if(action){
    if(action.startsWith("go-")){go(action.slice(3));return;}
    if(action==="new-patient")openForm("patients");
    if(action==="new-appointment"){if(!db.patients.length){toast("Cadastre um paciente primeiro.");return;}openForm("appointments");}
    if(action==="new-triage"){if(!db.patients.length){toast("Cadastre um paciente primeiro.");return;}openForm("triage");}
    if(action.startsWith("new-")){const type=action.slice(4);if(["appointments","triage","exams","admissions"].includes(type)&&!db.patients.length){toast("Cadastre um paciente primeiro.");return;}openForm(type);}
    if(action==="export")exportJSON();
    if(action==="print")window.print();
    if(action==="reset"&&confirm("Restaurar os dados de demonstração? Isso substituirá os dados atuais deste navegador.")){localStorage.removeItem(STORAGE_KEY);db=blankDB();seedIfEmpty();render();toast("Dados de demonstração restaurados.");}
    return;
  }
  const edit=e.target.closest("[data-edit]");if(edit){openForm(edit.dataset.edit,edit.dataset.id);return;}
  const del=e.target.closest("[data-delete]");if(del){deleteRecord(del.dataset.delete,del.dataset.id);return;}
  const finish=e.target.closest("[data-finish-triage]");if(finish){db.triage=db.triage.filter(t=>t.id!==finish.dataset.finishTriage);saveDB();logActivity("Triagem finalizada","Registro administrativo encerrado");render();toast("Registro finalizado.");return;}
  const move=e.target.closest("[data-stock-move]");if(move){const item=db.stock.find(x=>x.id===move.dataset.stockMove);const amount=prompt(`Movimentação de ${item.name}. Digite uma quantidade positiva para entrada ou negativa para saída:`);if(amount===null)return;const n=Number(amount);if(!Number.isFinite(n)||n===0||Number(item.quantity)+n<0){toast("Quantidade inválida.");return;}item.quantity=Number(item.quantity)+n;saveDB();logActivity("Movimentação de estoque",`${item.name}: ${n>0?"entrada":"saída"} de ${Math.abs(n)}`);render();toast("Estoque atualizado.");return;}
  const bedToggle=e.target.closest("[data-bed-toggle]");if(bedToggle){const bed=db.beds.find(b=>b.id===bedToggle.dataset.bedToggle);if(bed.status==="Ocupado"){bed.status="Disponível";bed.patient="";}else if(bed.status==="Disponível"){const who=prompt("Nome fictício do paciente que ocupará o leito:");if(who===null)return;bed.status="Ocupado";bed.patient=who.trim()||"Paciente não identificado";}else{toast("Leito em manutenção.");return;}saveDB();render();toast("Situação do leito atualizada.");}
});
$("loginForm").addEventListener("submit",login);
$("logoutButton").addEventListener("click",logout);
$("mobileMenu").addEventListener("click",()=>$("sidebar").classList.toggle("open"));
$("helpButton").addEventListener("click",()=>alert("GUIA RÁPIDO DO AURORA\n\n1. Entre com um dos perfis de demonstração.\n2. Cadastre pacientes e agendamentos.\n3. Consulte a agenda do dia.\n4. Registre triagem e internações.\n5. Gerencie estoque, leitos e funcionários conforme seu perfil.\n6. Exporte os dados em JSON.\n\nEste sistema é um protótipo acadêmico. Não insira dados reais."));
$("exportTop").addEventListener("click",exportJSON);
$("closeModal").addEventListener("click",closeModal);
$("cancelModal").addEventListener("click",closeModal);
$("dynamicForm").addEventListener("submit",saveForm);
$("modalBackdrop").addEventListener("click",e=>{if(e.target===$("modalBackdrop"))closeModal();});
$("pageHost").addEventListener("change",e=>{
  if(e.target.matches("[data-status-id]")){
    const a=db.appointments.find(x=>x.id===e.target.dataset.statusId);
    if(a){a.status=e.target.value;saveDB();logActivity("Status de consulta atualizado",`${patientName(a.patientId)} · ${a.status}`);render();toast("Status atualizado.");}
  }
  if(e.target.id==="patientStatusFilter"||e.target.id==="appointmentFilter")filterVisibleTable();
});
$("pageHost").addEventListener("input",e=>{if(e.target.id==="tableSearch")filterVisibleTable();});
function filterVisibleTable(){
  const query=($("tableSearch")?.value||"").toLowerCase();
  const filter=$("patientStatusFilter")?.value||$("appointmentFilter")?.value||"all";
  const type=currentPage==="patients"?"patients":currentPage==="appointments"?"appointments":null;
  if(!type)return;
  let list=db[type];
  if(type==="patients"&&currentUser.role==="doctor")list=list.filter(p=>db.appointments.some(a=>a.patientId===p.id&&a.doctor===currentUser.name));
  if(type==="appointments"&&currentUser.role==="doctor")list=list.filter(a=>a.doctor===currentUser.name);
  list=list.filter(x=>{
    const text=type==="patients"?[x.name,x.cpf,x.phone].join(" "):[patientName(x.patientId),x.specialty,x.doctor].join(" ");
    return text.toLowerCase().includes(query)&&(filter==="all"||x.status===filter);
  });
  const rows=type==="patients"?list.map(p=>`<tr><td>${personCell(p.name,p.email||"Sem e-mail")}</td><td>${escapeHTML(p.cpf)}</td><td>${escapeHTML(p.phone)}</td><td>${dateBR(p.birth)}</td><td>${statusBadge(p.status)}</td><td>${currentUser.role==="doctor"?"—":actionButtons("patients",p.id)}</td></tr>`).join(""):list.map(a=>`<tr><td>${personCell(patientName(a.patientId))}</td><td>${escapeHTML(a.specialty)}</td><td>${escapeHTML(a.doctor)}</td><td>${dateBR(a.date)} · ${escapeHTML(a.time)}</td><td>${statusBadge(a.status)}</td><td><select class="status-select" data-status-id="${a.id}">${["Agendado","Em atendimento","Concluído","Cancelado"].map(s=>`<option ${s===a.status?"selected":""}>${s}</option>`).join("")}</select></td><td>${currentUser.role==="admin"||currentUser.role==="reception"?actionButtons("appointments",a.id):"—"}</td></tr>`).join("");
  const headers=type==="patients"?["PACIENTE","CPF","TELEFONE","NASCIMENTO","STATUS","AÇÕES"]:["PACIENTE","ESPECIALIDADE","PROFISSIONAL","DATA / HORA","STATUS","ATUALIZAR","AÇÕES"];
  $(""+(type==="patients"?"patientTable":"appointmentTable")).innerHTML=table(headers,rows);
}
seedIfEmpty();
