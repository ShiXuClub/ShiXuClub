import { icon } from "./icons.js";
import { firebaseConfig } from "./firebase-config.js";
import { demoStore } from "./demo.js";
import { approvedOrder, categoryOf, cents, clockValue, customPeriod, dateLabel, dateTime, earnings, filterPeriod, money, number, parseClock, period, projectCategories, ranges, roles, split, stats } from "./domain.js";

const root = document.querySelector("#app");
const commonNav = {
  home:["home","工作台"], projects:["box","项目管理"], orders:["orders","订单管理"],
  finance:["wallet","财务流水"], people:["users","陪玩管理"], bosses:["crown","老板管理"],
  report:["plus","订单报备"], mine:["orders","我的订单"],
};
const managerPages = ["home","projects","orders","finance","people","bosses"];
const playerPages = ["home","report","mine","finance"];
const defaultRange = "today";
const categoryOptions = Object.entries(projectCategories);
const emptyDb = () => ({people:[],projects:[],orders:[],reports:[],receptionIncome:[]});
const state = { person:null, db:emptyDb(), page:"home", range:defaultRange, customDates:null, projectCategory:"all",
  orderTab:"approved", memberTab:"ranking", side:"manager", menu:false, modal:null, error:"" };
let store;
let toastTimer;
let refreshing = 0;
const searchQueries = new Map();
const renderResults = new Map();

const e = value => String(value ?? "").replace(/[&<>"']/g, character=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[character]));
const isManager = () => state.person?.role === "manager";
const recent = orders => [...orders].sort((first,second)=>second.at - first.at);
const selectedRange = () => state.range === "custom" ? state.customDates : state.range;
const list = () => recent(filterPeriod(state.db.orders,selectedRange()));
function withReceptionIncome(orders, income) {
  const totals = stats(orders,state.person);
  const reception = income.reduce((sum,entry)=>sum + entry.amount,0);
  return {...totals,reception:totals.reception + reception,earned:totals.earned + reception};
}
const action = (name, label, decoration="", value="") =>
  `<button type="button" class="${decoration}" data-act="${name}" data-value="${e(value)}">${label}</button>`;
const badge = (label, tone="blue") => `<span class="badge ${tone}">${label}</span>`;
const avatar = (name, tone="") => `<span class="avatar ${tone}" aria-hidden="true">${e([...name][0])}</span>`;
const empty = (message="该时间范围暂无数据") => `<div class="empty">${icon("orders",28)}<p>${message}</p></div>`;
const buttonText = (glyph,label) => `${icon(glyph,17)}<span>${label}</span>`;
const brand = () => `<div class="brand"><img src="./mark.svg" alt="" width="43" height="43"><div><strong>时序 <span>ShiXu</span></strong><small>俱乐部管理系统</small></div></div>`;

function notify(message, error=false) {
  const node = document.querySelector("#toast");
  node.textContent = message;
  node.className = `toast visible ${error ? "error" : ""}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(()=>node.className="toast",3600);
}
function errorText(error) {
  const translations = {
    "auth/invalid-credential":"账号或密码不正确。",
    "auth/invalid-email":"请输入有效的账号或邮箱。",
    "auth/email-already-in-use":"此账号已被使用。",
    "auth/weak-password":"请设置符合 Firebase 密码要求的密码。",
    "auth/too-many-requests":"尝试次数过多，请稍后重试。",
    "auth/network-request-failed":"连接失败，请检查网络后重试。",
    "permission-denied":"当前账号无权进行此操作，或资料已更新。请刷新后重试。",
    unavailable:"暂时无法连接数据库，请稍后重试。",
  };
  return translations[error.code] || (error.code ? "操作失败，请检查 Firebase 配置或稍后重试。" : error.message);
}
async function refresh(renderAfter=true) {
  const ticket = ++refreshing;
  const person = state.person;
  if (!person) return;
  try {
    const db = await store.load(person);
    if (ticket !== refreshing || person !== state.person) return;
    state.db = isManager() ? {...db,receptionIncome:[]} : {
      ...db,
      orders:db.orders.filter(order=>order.playerId === person.id),
      receptionIncome:db.orders.filter(order=>order.receptionId === person.id)
        .map(order=>({at:order.at,amount:order.reception})),
    };
    state.error = "";
    if (renderAfter && !state.modal && !document.querySelector("#report-form :focus")) render();
  } catch (error) {
    if (ticket !== refreshing || person !== state.person) return;
    if (error.code === "club/member-removed") {
      state.side = "player";
      await enter(null);
      notify(error.message,true);
      return;
    }
    state.error = errorText(error);
    if (renderAfter && !state.modal) render();
  }
}
async function enter(person) {
  searchQueries.clear();
  state.person = person;
  state.db = emptyDb();
  state.error = "";
  state.page = "home";
  state.range = defaultRange;
  state.customDates = null;
  state.projectCategory = "all";
  state.orderTab = "approved";
  state.memberTab = "ranking";
  state.menu = false;
  state.modal = null;
  if (person) await refresh();
  else render();
}

function rangePicker() {
  const custom = state.range === "custom";
  return `<div class="range-controls"><div class="segmented" role="group" aria-label="统计范围">${Object.entries(ranges).map(([key,label])=>
    `<button type="button" data-act="range" data-value="${key}" aria-pressed="${state.range === key}" class="${state.range === key ? "selected" : ""}">${label}</button>`).join("")}
    <button type="button" data-act="custom-range" aria-pressed="${custom}" class="${custom ? "selected" : ""}">自定义</button>
    </div>${custom ? `<small class="range-dates">${e(state.customDates.start)} 至 ${e(state.customDates.end)}</small>` : ""}</div>`;
}
function sidebar() {
  const groups = isManager() ? [["总览",managerPages.slice(0,1)],["业务管理",managerPages.slice(1)]] : [["总览",playerPages.slice(0,1)],["业务管理",playerPages.slice(1)]];
  return `<aside class="sidebar ${state.menu ? "open" : ""}" id="navigation">
    ${brand()}
    <nav aria-label="主导航">${groups.map(([title,pages])=>`<div class="nav-group"><p>${title}</p>${pages.map(key=>{
      const [glyph,label] = commonNav[key];
      return `<button data-act="page" data-value="${key}" ${state.page === key ? 'class="active" aria-current="page"' : ""}>${icon(glyph,19)}<span>${label}</span>${state.page === key ? '<i aria-hidden="true"></i>' : ""}</button>`;
    }).join("")}</div>`).join("")}</nav>
    <div class="side-bottom"><div class="workspace-status"><span class="status-dot"></span>${store.demo ? "演示工作区" : "正式工作区"}</div>
    ${action("logout",buttonText("exit","退出登录"),"logout")}</div>
  </aside>`;
}

const subtitles = {
  projects:"维护订单报备可选的服务项目与价格。",
  orders:"审核订单报备，查看已入账的订单明细。",
  finance:"按订单查看已入账的收入与收益。",
  people:"管理陪玩与接待账号，查看个人收益与排名。",
  bosses:"查看老板的点单记录与消费排名。",
  report:"填写本次服务信息并提交给店长审核。",
  mine:"查看由你担任陪玩的已审核订单与收益。",
};
function pageHeading(title, extra="") {
  return `<div class="page-heading"><div><h1>${title}</h1><p>${subtitles[state.page]}</p></div>${extra}</div>`;
}
function panelHeader(glyph,title,extra="",note="") {
  return `<div class="panel-heading"><div class="panel-title"><span class="panel-icon">${icon(glyph,18)}</span><div><h2>${title}</h2>${note ? `<p>${note}</p>` : ""}</div></div>${extra}</div>`;
}
function metricCards() {
  const styles = { today:["coin","blue"], week:["chart","purple"], month:["wallet","pink"] };
  return `<div class="metric-grid">${Object.entries(ranges).map(([key,label])=>{
    const value = stats(filterPeriod(state.db.orders,key),state.person);
    const [glyph,tone] = styles[key];
    return `<article class="metric ${tone}"><div class="metric-top"><span class="mini-icon">${icon(glyph,21)}</span><span class="metric-period">${label}</span></div>
    <p>${label}营收</p><div class="metric-bottom"><strong>${money(value.amount)}</strong><span>${number(value.count)} 单</span></div></article>`;
  }).join("")}</div>`;
}

function dashboard() {
  const data = list(), current = withReceptionIncome(data,filterPeriod(state.db.receptionIncome,selectedRange()));
  const breakdown = [
    ["总单量", number(current.count) + " 单"],["总金额",money(current.amount)],
    ["接待收益",money(current.reception)],["陪玩收益",money(current.player)],
    [isManager() ? "团队收益" : "总收益",money(current.earned)],
  ];
  const parts = isManager()
    ? [["陪玩收益",current.player,"blue"],["接待收益",current.reception,"pink"],["团队收益",current.team,"purple"]]
    : [["陪玩收益",current.player,"blue"],["接待收益",current.reception,"pink"]];
  const total = parts.reduce((sum,part)=>sum+part[1],0);
  let cursor = 0;
  const wedges = parts.map(([,value,color])=>{
    const start = cursor;
    cursor += value / (total || 1) * 100;
    return `var(--donut-${color}) ${start}% ${Math.min(cursor,100)}%`;
  });
  const composition = `<div class="composition">
    <div class="donut" style="--wedges:${total ? wedges.join(",") : "#eef0f8 0% 100%"}"><div><small>${isManager() ? "总金额" : "总收益"}</small><strong>${money(total)}</strong></div></div>
    <div class="legend">${parts.map(([label,value,color])=>`<div><i class="${color}"></i><span>${label}</span><strong>${money(value)}</strong></div>`).join("")}</div>
  </div>`;
  return `<section class="hero">
    <div class="hero-content"><div class="hero-date">${icon("calendar",15)}${dateLabel(Date.now())}</div>
    <h1>欢迎回来，${e(state.person.name)}</h1>
    <p>${isManager() ? "在这里掌握俱乐部的订单与收益动态。" : "查看你的订单、报备和收益动态。"}</p>
    ${isManager() ? action("pending",buttonText("orders","查看待审核订单")+icon("chevron",15),"hero-cta") : action("page",buttonText("plus","提交订单报备")+icon("chevron",15),"hero-cta","report")}</div>
    <div class="hero-art" aria-hidden="true"><i class="orbit"></i><i class="orbit orbit-two"></i><div class="glass"></div><span class="star star-one">✦</span><span class="star star-two">✦</span><span class="star star-three">✧</span><i class="little-orb"></i></div>
  </section>
  <section class="overview"><div class="section-title"><h2>营收概览</h2><span>${icon("clock",14)} 北京时间</span></div>${metricCards()}</section>
  <div class="analytics">
    <section class="panel detail-panel">${panelHeader("chart","收益明细",rangePicker())}
      <div class="summary-strip">${breakdown.map(([label,value],index)=>`<div class="${index === 4 ? "highlight" : ""}"><span>${label}</span><strong>${value}</strong></div>`).join("")}</div>
      ${trend(data)}
    </section>
    <section class="panel split-panel">${panelHeader("layers",isManager() ? "收益分布" : "我的收益分布",badge(ranges[state.range] || "自定义","quiet"))}${composition}</section>
  </div>
  <section class="panel recent-panel">${panelHeader("orders","近期订单",action("page","查看全部"+icon("arrow",15),"plain-link",isManager() ? "orders" : "mine"))}
    ${orderTable(recent(state.db.orders),{key:"recent",label:"近期订单",compact:true,limit:5})}
  </section>`;
}

function trend(orders) {
  const [start,end] = period(selectedRange());
  const hour = 3600000, day = hour * 24;
  const singleDay = end - start === day;
  const interval = singleDay ? 4 * hour : state.range === "month" ? day * 5 : Math.ceil((end-start) / (7 * day)) * day;
  const buckets = Array.from({length:Math.ceil((end-start)/interval)},(_,index)=>({ at:start + index*interval, amount:0 }));
  for (const order of orders) buckets[Math.floor((order.at-start)/interval)].amount += order.amount;
  const max = Math.max(1,...buckets.map(bucket=>bucket.amount));
  return `<div class="trend"><div class="trend-top"><span>营收走势</span><span>总金额</span></div><div class="chart-bars" role="list" aria-label="营收走势">${buckets.map(({at,amount})=>{
    const label = singleDay ? clockValue(at).slice(11) : clockValue(at).slice(5,10).replace("-","/");
    return `<div class="bar-col" role="listitem" tabindex="0" aria-label="${label} ${money(amount)}"><div class="bar-area"><span class="bar-tip">${money(amount)}</span><i style="--bar:${Math.round(amount/max*100)}%"></i></div><small>${label}</small></div>`;
  }).join("")}</div></div>`;
}

function tableMarkup(headers, rows, message) {
  if (!rows.length) return empty(message);
  return `<div class="table-wrap"><table><thead><tr>${headers.map(header=>`<th scope="col">${header}</th>`).join("")}</tr></thead><tbody>${rows.map(({cells})=>`<tr>${cells.map((cell,index)=>`<td data-label="${headers[index]}">${cell}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
}
const normalizeSearch = value => String(value ?? "").normalize("NFKC").toLocaleLowerCase("zh-CN");
function searchableTable(headers, rows, {key,label,hint,limit,emptyMessage}) {
  const indexedRows = rows.map(({terms,cells})=>({cells,text:terms.map(normalizeSearch).join("\n")}));
  function results(query) {
    const tokens = normalizeSearch(query).trim().split(/\s+/).filter(Boolean);
    const matches = tokens.length
      ? indexedRows.filter(({text})=>tokens.every(token=>text.includes(token)))
      : indexedRows.slice(0,limit);
    return {
      status:tokens.length ? `找到 ${matches.length} 条` : "",
      markup:tableMarkup(headers,matches,rows.length ? "没有符合搜索条件的记录" : emptyMessage),
    };
  }
  renderResults.set(key,results);
  const query = searchQueries.get(key) || "";
  const {status,markup} = results(query);
  return `<div class="searchable-list">
    <div class="search-tools" role="search" aria-label="${label}">
      <div class="search-field">${icon("search",17)}
        <input type="search" data-table-search="${key}" value="${e(query)}" placeholder="${hint}"
          aria-label="搜索${label}" aria-controls="${key}-results" autocomplete="off">
        <button type="button" class="search-clear" data-act="clear-search" aria-label="清除关键词" ${query ? "" : "hidden"}>${icon("close",15)}</button>
      </div>
      <span class="search-status" aria-live="polite">${status}</span>
    </div>
    <div id="${key}-results" class="search-results">${markup}</div>
  </div>`;
}
function updateSearch(input) {
  const key = input.dataset.tableSearch;
  searchQueries.set(key,input.value);
  const {status,markup} = renderResults.get(key)(input.value);
  const section = input.closest(".searchable-list");
  section.querySelector(".search-results").innerHTML = markup;
  section.querySelector(".search-status").textContent = status;
  section.querySelector(".search-clear").hidden = !input.value;
}
const personCell = (name,tone) => `<span class="person-cell">${avatar(name,tone)}${e(name)}</span>`;
const sumCell = amount => `<strong class="money">${money(amount)}</strong>`;
const orderTerms = order => [order.playerName,order.receptionName,order.boss,order.projectName,dateTime(order.at),money(order.amount)];
const orderSearchHint = "搜索陪玩、接待、老板或项目";
const deleteButton = (type,id) => action(`delete-${type}`,"删除","small-button danger",id);
const rowActions = (...buttons) => `<div class="row-actions">${buttons.join("")}</div>`;
function orderTable(orders,{key,label,pending=false,compact=false,limit,canDelete=false}) {
  const headers = ["陪玩昵称","老板昵称","项目","接单日期＆时间","总金额"];
  if (!compact) headers.splice(1,0,"接待昵称");
  if (!isManager() && !pending) headers.push("总收益");
  if (pending || canDelete) headers.push("操作");
  else if (compact && isManager()) headers.push("状态");
  return searchableTable(headers, orders.map(order=>{
    const row = [personCell(order.playerName),e(order.boss),e(order.projectName),`<time>${dateTime(order.at)}</time>`,sumCell(order.amount)];
    if (!compact) row.splice(1,0,e(order.receptionName));
    if (!isManager() && !pending) row.push(sumCell(earnings(order,state.person)));
    if (pending) row.push(action("review","审核","small-button",order.id));
    else if (canDelete) row.push(deleteButton("order",order.id));
    else if (compact && isManager()) row.push(badge("已入账","green"));
    return {cells:row,terms:orderTerms(order)};
  }),{key,label,hint:orderSearchHint,limit,emptyMessage:pending ? "暂无待审核报备" : undefined});
}

function projectsPage() {
  const category = state.projectCategory;
  const rows = (category === "all" ? state.db.projects : state.db.projects.filter(project=>categoryOf(project) === category))
    .slice().sort((a,b)=>Number(b.active)-Number(a.active) || a.name.localeCompare(b.name,"zh-CN"));
  return pageHeading("项目管理",action("project",buttonText("plus","新增项目"),"primary")) +
    tabs([["all","全部"],...categoryOptions],category,"project-category","项目分类") +
    `<section class="panel">${panelHeader("box",projectCategories[category] || "项目与价格",badge(rows.length + " 个项目","quiet"))}
    ${searchableTable(["项目名称","分类","金额","状态","操作"],rows.map(project=>{
      const status = project.active ? "已启用" : "已停用";
      const categoryLabel = projectCategories[categoryOf(project)];
      return {
        terms:[project.name,categoryLabel,money(project.amount),status],
        cells:[e(project.name),badge(categoryLabel,"quiet"),sumCell(project.amount),badge(status,project.active ? "green" : "quiet"),
          rowActions(action("project","编辑","small-button",project.id),deleteButton("project",project.id))],
      };
    }),{key:"projects",label:"项目",hint:"搜索名称、分类、金额或状态",emptyMessage:"此分类暂无项目"})}</section>`;
}

function tabs(items, active, event, label="切换视图") {
  return `<div class="tabs" role="group" aria-label="${label}">${items.map(([id,label])=>`<button type="button" data-act="${event}" data-value="${id}" class="${id === active ? "active" : ""}" aria-pressed="${id === active}">${label}</button>`).join("")}</div>`;
}
function ordersPage() {
  if (!isManager()) {
    return pageHeading("我的订单",action("page",buttonText("plus","订单报备"),"primary","report")) +
      `<section class="panel">${panelHeader("orders","已审核订单",rangePicker())}${orderTable(list(),{key:"mine",label:"我的订单"})}</section>`;
  }
  const pending = state.orderTab === "pending";
  return pageHeading("订单管理") + tabs([["approved","订单明细"],["pending",`待审核 <span>${state.db.reports.length}</span>`]],state.orderTab,"order-tab") +
    `<section class="panel">${panelHeader(pending ? "clock" : "orders",pending ? "待审核报备" : "陪玩订单明细",pending ? "" : rangePicker())}
    ${orderTable(pending ? recent(state.db.reports) : list(),{
      key:pending ? "pending-orders" : "approved-orders",label:pending ? "待审核报备" : "订单明细",pending,canDelete:!pending,
    })}</section>`;
}
function financePage() {
  const orders = list();
  const receptionIncome = recent(filterPeriod(state.db.receptionIncome,selectedRange()));
  const value = withReceptionIncome(orders,receptionIncome);
  const labels = ["总金额","接待收益","陪玩收益",isManager() ? "团队收益" : "总收益"];
  const orderLabels = isManager() ? labels : ["总金额","陪玩收益"];
  return pageHeading("财务流水") +
    `<div class="finance-totals">${[value.amount,value.reception,value.player,value.earned].map((amount,index)=>
      `<div class="panel mini-total"><span>${labels[index]}</span><strong>${money(amount)}</strong></div>`).join("")}</div>
    <section class="panel finance-income">${panelHeader("wallet",isManager() ? "收入明细" : "陪玩收入明细",rangePicker())}
    ${searchableTable(["接单日期＆时间","老板昵称","项目",...orderLabels],orders.map(order=>({
      terms:orderTerms(order),
      cells:[dateTime(order.at),e(order.boss),e(order.projectName),sumCell(order.amount),
        ...(isManager() ? [sumCell(order.reception),sumCell(order.player),sumCell(order.team)] : [sumCell(order.player)])],
    })),{key:"order-income",label:"订单收入",hint:orderSearchHint})}</section>
    ${receptionIncome.length ? `<section class="panel finance-income">${panelHeader("coin","接待收入明细")}
    ${searchableTable(["接单日期＆时间","接待收益"],receptionIncome.map(entry=>({
      terms:[dateTime(entry.at),money(entry.amount)],cells:[dateTime(entry.at),sumCell(entry.amount)],
    })),{key:"reception-income",label:"接待收入",hint:"搜索日期或接待收益金额"})}</section>` : ""}`;
}

function peoplePage() {
  const people = state.db.people.filter(person=>person.role !== "manager");
  const orders = list();
  const rows = people.map(person=>({ person,...stats(orders.filter(order=>order.participants.includes(person.id)),person) }))
    .sort((a,b)=>b.earned-a.earned || b.count-a.count || a.person.name.localeCompare(b.person.name,"zh-CN"));
  const ranking = state.memberTab === "ranking";
  const memberTerms = person => [person.name,person.username,roles[person.role]];
  return pageHeading("陪玩管理",action("person",buttonText("plus","创建账号"),"primary")) +
    tabs([["ranking","收益排行榜"],["accounts","成员账号"]],state.memberTab,"member-tab") +
    `<section class="panel">${panelHeader("users",ranking ? "陪玩收益排行榜" : "陪玩与接待账号",ranking ? rangePicker() : badge(people.length + " 位成员","quiet"))}
    ${ranking ? searchableTable(["排名","昵称","身份","单量","接待收益","陪玩收益","总收益","操作"],
      rows.map(({person,count,reception,player,earned},i)=>({
        terms:memberTerms(person),
        cells:[`<span class="rank ${i<3 ? "top" : ""}">${i+1}</span>`,personCell(person.name),
          badge(roles[person.role],person.role==="reception" ? "pink" : "blue"),
          count,sumCell(reception),sumCell(player),sumCell(earned),
          rowActions(action("person-detail","明细","small-button",person.id),deleteButton("person",person.id))],
      })),{key:"member-ranking",label:"陪玩收益排行",hint:"搜索昵称、账号或身份"})
      : searchableTable(["昵称","登录账号","身份","操作"],people.map(person=>({
        terms:memberTerms(person),
        cells:[personCell(person.name),e(person.username),badge(roles[person.role]),
          rowActions(action("person","编辑","small-button",person.id),deleteButton("person",person.id))],
      })),{key:"member-accounts",label:"成员账号",hint:"搜索昵称、账号或身份",emptyMessage:"暂无成员账号"})}</section>`;
}
function bossesPage() {
  const groups = new Map();
  for (const order of list()) {
    if (!groups.has(order.boss)) groups.set(order.boss,[]);
    groups.get(order.boss).push(order);
  }
  const ranked = [...groups].map(([name,orders])=>({name,...stats(orders,state.person)}))
    .sort((a,b)=>b.amount-a.amount || b.count-a.count || a.name.localeCompare(b.name,"zh-CN"));
  return pageHeading("老板管理") + `<section class="panel">${panelHeader("crown","老板消费排行榜",rangePicker())}
  ${searchableTable(["排名","老板昵称","点单量","消费总额","操作"],ranked.map(({name,count,amount},i)=>({
    terms:[name],
    cells:[`<span class="rank ${i<3 ? "top" : ""}">${i+1}</span>`,personCell(name,"pink"),count,sumCell(amount),action("boss-detail","明细","small-button",name)],
  })),{key:"boss-ranking",label:"老板排行",hint:"搜索老板昵称"})}</section>`;
}

const option = (value,label,selected) => `<option value="${e(value)}" ${value === selected ? "selected" : ""}>${e(label)}</option>`;
let fieldIndex = 0;
function field(label, input) {
  const id = `field-${++fieldIndex}`;
  const control = input.replace(/<(input|select)\b/, `<$1 id="${id}"`);
  return `<div class="field"><label for="${id}">${label}</label>${control}</div>`;
}
const nameInput = (name,value="") => `<input name="${name}" value="${e(value)}" maxlength="60" required>`;
const amountInput = (amount="") => `<input name="amount" type="number" min="0.01" max="1000000" step="0.01" value="${e(amount)}" required>`;
const selectOptions = (choices,selected,placeholder) => option("",placeholder,selected) +
  choices.map(([value,label])=>option(value,label,selected)).join("");
function select(name,choices,selected="",placeholder="请选择") {
  return `<select name="${name}" required>${selectOptions(choices,selected,placeholder)}</select>`;
}
function reportProject(id, report) {
  const project = state.db.projects.find(item=>item.id === id);
  if (!report || id !== report.projectId) return project;
  return {id,name:report.projectName,amount:report.amount,category:categoryOf(project),removed:!project};
}
function projectOptions(category, report, selected="") {
  const projects = state.db.projects.filter(project=>project.active && project.id !== report?.projectId && categoryOf(project) === category);
  if (report) {
    const original = reportProject(report.projectId,report);
    if (categoryOf(original) === category) projects.unshift(original);
  }
  const choices = projects.map(project=>[
    project.id,`${project.name} · ${money(project.amount)}${project.removed ? "（已删除）" : ""}`,
  ]);
  const hint = category ? (choices.length ? "选择服务项目" : "此分类暂无可用项目") : "请先选择项目分类";
  return selectOptions(choices,selected,hint);
}
function reviewMember(id, role, report) {
  const person = state.db.people.find(item=>item.id === id);
  if (person?.role === role || (role === "player" && person?.role === "reception")) return person;
  if (id !== report[`${role}Id`]) return undefined;
  return {id,name:report[`${role}Name`],role,former:true};
}
function orderFields(report) {
  const review = Boolean(report);
  const category = report ? categoryOf(reportProject(report.projectId,report)) : "";
  const receptions = state.db.people.filter(person=>person.role === "reception" && (review || person.id !== state.person.id));
  const players = state.db.people.filter(person=>person.role !== "manager");
  if (report) {
    if (!players.some(person=>person.id === report.playerId)) players.unshift(reviewMember(report.playerId,"player",report));
    if (!receptions.some(person=>person.id === report.receptionId)) receptions.unshift(reviewMember(report.receptionId,"reception",report));
  }
  const participantOptions = people => people.map(person=>[person.id,person.name + (person.former ? "（报备时记录）" : "")]);
  return `<div class="form-grid">
    ${field("老板昵称",nameInput("boss",report?.boss))}
    ${review ? field("陪玩昵称",select("playerId",participantOptions(players),report.playerId)) : ""}
    ${field("接待昵称",select("receptionId",participantOptions(receptions),report?.receptionId,"选择负责派单的接待"))}
    ${field("接单日期＆时间（北京时间）",`<input name="at" type="datetime-local" min="2000-01-01T00:00" max="2100-12-31T23:59" value="${clockValue(report?.at ?? Date.now())}" required>`)}
    ${field("项目分类",select("category",categoryOptions,category,"选择项目分类"))}
    ${field("项目",`<select name="projectId" required>${projectOptions(category,report,report?.projectId)}</select>`)}
    ${review ? field("总金额（元）",amountInput(report.amount / 100)) : ""}
    </div>`;
}
function commissionPreview(amount) {
  const {team,reception,player} = split(amount);
  return `<div><small>团队 · 15%</small><strong>${money(team)}</strong></div><div><small>接待 · 15%</small><strong>${money(reception)}</strong></div><div><small>陪玩 · 70%</small><strong>${money(player)}</strong></div>`;
}
function reportPage() {
  return pageHeading("订单报备") + `<div class="report-layout">
    <section class="panel">${panelHeader("orders","填写订单")}
      <form id="report-form" class="body-form" data-form="report">${orderFields()}<div class="form-actions"><button class="primary">${buttonText("check","提交审核")}</button></div></form>
    </section>
    <section class="panel report-summary">${panelHeader("layers","订单分成")}<div class="preview-values" id="report-split">${commissionPreview(0)}</div>
      <div class="pending-note">${icon("clock",18)}<div><strong>${state.db.reports.length} 单等待审核</strong><p>审核通过后，订单会显示在「我的订单」和「财务流水」。</p></div></div>
    </section>
  </div>`;
}

const deletions = {
  "delete-project":{collection:"projects",method:"deleteProject",label:"项目",name:item=>item.name,
    note:"删除后，该项目将从报备选项移除。已有订单和待审核报备会保留原项目资料。"},
  "delete-order":{collection:"orders",method:"deleteOrder",label:"订单",name:item=>`${item.boss} · ${item.projectName} · ${money(item.amount)}`,
    note:"删除后，该订单及其分成将从双方订单、财务流水和排行统计中移除。"},
  "delete-person":{collection:"people",method:"deletePerson",label:"成员",name:item=>`${item.name}（${item.username}）`,
    note:"删除后，该成员将失去俱乐部访问权限，并从名单和排行移除。历史订单和待审核报备会保留。"},
};
function modalMarkup() {
  if (!state.modal) return "";
  const {type,id} = state.modal;
  let title = "", body = "";
  if (type === "custom-range") {
    title = "选择日期范围";
    const today = clockValue(Date.now()).slice(0,10);
    const {start,end} = state.customDates || {start:today,end:today};
    body = `<form class="body-form" data-form="custom-range">
      <div class="form-grid">
        ${field("开始日期",`<input type="date" name="start" value="${e(start)}" required>`)}
        ${field("结束日期",`<input type="date" name="end" value="${e(end)}" required>`)}
      </div>
      <p class="date-note">按北京时间统计，包含开始日期和结束日期当天。</p>
      <p class="form-error" role="alert" hidden></p>
      <div class="form-actions">${action("close","取消","secondary")}<button class="primary">应用日期</button></div>
    </form>`;
  }
  const deletion = deletions[type];
  if (deletion) {
    const item = state.db[deletion.collection].find(entry=>entry.id === id);
    if (!item) return "";
    title = `删除${deletion.label}`;
    body = `<form class="body-form" data-form="delete">
      <p class="delete-target">${e(deletion.name(item))}</p><p class="delete-note">${deletion.note}</p>
      <p class="form-error" role="alert" hidden></p>
      <div class="form-actions">${action("close","取消","secondary")}<button class="primary confirm-delete">确认删除</button></div>
    </form>`;
  }
  if (type === "project") {
    const project = state.db.projects.find(item=>item.id === id);
    title = project ? "编辑项目" : "新增项目";
    body = `<form class="body-form" data-form="project"><div class="form-grid">
      ${field("项目名称",nameInput("name",project?.name))}
      ${field("项目分类",select("category",categoryOptions,project ? categoryOf(project) : state.projectCategory,"选择项目分类"))}
      ${field("金额（元）",amountInput(project ? project.amount / 100 : ""))}
      ${field("状态",select("active",[["yes","启用"],["no","停用"]],project?.active === false ? "no" : "yes"))}
    </div><div class="form-actions">${action("close","取消","secondary")}<button class="primary">保存项目</button></div></form>`;
  }
  if (type === "person") {
    const person = state.db.people.find(item=>item.id === id);
    title = person ? "编辑成员" : "创建账号";
    body = `<form class="body-form" data-form="person"><div class="form-grid">
      ${field("昵称",nameInput("name",person?.name))}
      ${field("登录账号",`<input name="username" value="${e(person?.username)}" pattern="[a-zA-Z0-9._\\-]{3,40}" placeholder="3–40 位字母、数字或 . _ -" ${person ? "readonly" : ""} required>`)}
      ${person ? "" : field("登录密码",'<input type="password" name="password" minlength="6" maxlength="128" autocomplete="new-password" placeholder="至少 6 位" required>')}
      ${field("身份",select("role",[["player","陪玩"],["reception","接待"]],person?.role || "player"))}
    </div><div class="form-actions">${action("close","取消","secondary")}<button class="primary">${person ? "保存成员" : "创建账号"}</button></div></form>`;
  }
  if (type === "review") {
    const report = state.db.reports.find(item=>item.id === id);
    if (!report) return "";
    title = "审核订单";
    body = `<form class="body-form" data-form="review">${orderFields(report)}
      <div class="preview-values" id="review-split">${commissionPreview(report.amount)}</div>
      <div class="form-actions review-actions">${action("reject","驳回报备","danger-button",id)}
      ${action("close","取消","secondary")}<button class="primary">${buttonText("check","通过并入账")}</button></div></form>`;
  }
  if (type === "person-detail") {
    const person = state.db.people.find(item=>item.id === id);
    if (!person) return "";
    title = e(person.name) + " · 收益明细";
    const orders = list().filter(order=>order.participants.includes(person.id));
    const value = stats(orders,person);
    body = `<div class="body-form"><div class="preview-values">
      <div><small>接待收益</small><strong>${money(value.reception)}</strong></div>
      <div><small>陪玩收益</small><strong>${money(value.player)}</strong></div>
      <div><small>总收益</small><strong>${money(value.earned)}</strong></div></div>
      ${searchableTable(["接单日期＆时间","老板昵称","项目","收益"],orders.map(order=>({
        terms:orderTerms(order),cells:[dateTime(order.at),e(order.boss),e(order.projectName),sumCell(earnings(order,person))],
      })),{key:"person-detail",label:"成员收益明细",hint:orderSearchHint})}</div>`;
  }
  if (type === "boss-detail") {
    title = e(id) + " · 点单明细";
    body = `<div class="body-form">${orderTable(list().filter(order=>order.boss === id),{
      key:"boss-detail",label:"老板点单明细",compact:true,
    })}</div>`;
  }
  const wide = type.endsWith("-detail") ? "wide" : "";
  return `<dialog class="${wide}" aria-labelledby="dialog-title"><div class="dialog-head"><h2 id="dialog-title">${title}</h2>
    ${action("close",icon("close"),"icon-button")} </div>${body}</dialog>`;
}

function login() {
  return `<main class="login-layout"><div class="login-cover">${brand()}
    <div class="login-intro"><h1>时序 ShiXu</h1><p>俱乐部订单报备与收益管理</p></div>
    <div class="hero-art" aria-hidden="true"><i class="orbit"></i><i class="orbit orbit-two"></i><div class="glass"></div><span class="star star-one">✦</span><span class="star star-two">✦</span><i class="little-orb"></i></div>
  </div><div class="login-area"><div class="login-card"><h1>登录工作台</h1><p>选择登录身份，输入账号与密码</p>
    <div class="login-switch" aria-label="登录身份">${["manager","player"].map(side=>`<button data-act="side" data-value="${side}" aria-pressed="${state.side === side}" class="${state.side === side ? "selected" : ""}">${icon(side==="manager"?"crown":"user",18)}${roles[side]}</button>`).join("")}</div>
    <form data-form="login" class="login-form">
      ${field("登录账号",'<input name="account" autocomplete="username" placeholder="输入账号或邮箱" required>')}
      ${field("密码",`<div class="password"><input type="password" name="password" autocomplete="current-password" placeholder="输入密码" required><button type="button" class="icon-button" data-act="password" aria-label="显示密码">${icon("eye",19)}</button></div>`)}
      <button class="primary login-button">登录${icon("arrow",18)}</button>
    </form>
    ${store.demo ? `<div class="demo-choice">演示工作区 ${action("demo",`体验${roles[state.side]}端`,"plain-link")}</div>` : ""}
  </div></div></main>`;
}
const views = {home:dashboard,projects:projectsPage,orders:ordersPage,finance:financePage,people:peoplePage,bosses:bossesPage,report:reportPage,mine:ordersPage};
function render() {
  fieldIndex = 0;
  renderResults.clear();
  if (!state.person) { root.innerHTML = login(); return; }
  const activeSearch = document.activeElement?.dataset.tableSearch;
  const selection = activeSearch && [document.activeElement.selectionStart,document.activeElement.selectionEnd];
  const oldReport = state.page === "report" && root.querySelector("#report-form");
  const draft = oldReport && new FormData(oldReport);
  const name = e(state.person.name);
  root.innerHTML = `<div class="layout">
    ${sidebar()}${state.menu ? '<button class="scrim" data-act="menu" aria-label="关闭菜单"></button>' : ""}
    <div class="workspace">
      <header class="topbar">
        <button class="icon-button menu-toggle" data-act="menu" aria-label="打开菜单" aria-expanded="${state.menu}" aria-controls="navigation">${icon("menu",23)}</button>
        <div class="crumb"><span>管理中心</span>${icon("chevron",14)}<strong>${commonNav[state.page][1]}</strong></div>
        <div class="top-actions"><button data-act="refresh" class="top-refresh" title="刷新数据" aria-label="刷新数据">${icon("refresh",17)}</button>
        <div class="account">${avatar(state.person.name,"profile-avatar")}<div><strong>${name}</strong><small>${roles[state.person.role]}</small></div></div></div>
      </header>
      <main class="content">${state.error ? `<div class="error-banner" role="alert">${e(state.error)} ${action("refresh","重新加载","plain-link")}</div>` : ""}
        ${views[state.page]()}
        <footer>时序 ShiXu · 俱乐部管理系统</footer>
      </main>
    </div>
  </div>${modalMarkup()}`;
  if (draft) {
    const report = root.querySelector("#report-form");
    for (const [name,value] of draft) {
      if (name !== "projectId") report.elements[name].value = value;
    }
    report.elements.projectId.innerHTML = projectOptions(report.elements.category.value,null,draft.get("projectId"));
    const project = state.db.projects.find(item=>item.id === report.elements.projectId.value);
    root.querySelector("#report-split").innerHTML = commissionPreview(project?.amount || 0);
  }
  const dialog = root.querySelector("dialog");
  if (dialog) {
    dialog.querySelector(".dialog-head button").setAttribute("aria-label","关闭");
    dialog.addEventListener("cancel",event=>{
      event.preventDefault();
      if (!dialog.querySelector("[data-busy]")) closeModal();
    });
    dialog.showModal();
  }
  if (activeSearch) {
    const input = root.querySelector(`[data-table-search="${activeSearch}"]`);
    input?.focus({preventScroll:true});
    input?.setSelectionRange(...selection);
  }
}
let modalTrigger;
function closeModal() {
  searchQueries.delete(state.modal?.type);
  state.modal = null;
  render();
  if (modalTrigger) {
    const {act,value} = modalTrigger;
    [...root.querySelectorAll("[data-act]")].find(item=>item.dataset.act === act && item.dataset.value === value)?.focus();
  }
  modalTrigger = null;
}
function navigate(page) {
  if (state.page !== page) {
    searchQueries.clear();
    state.page = page;
    state.range = defaultRange;
    state.customDates = null;
    state.projectCategory = "all";
    state.orderTab = "approved";
    state.memberTab = "ranking";
  }
  state.menu = false;
  window.scrollTo(0,0);
  render();
  void refresh();
}

root.addEventListener("click",async event=>{
  const button = event.target.closest("[data-act]");
  if (!button || button.disabled) return;
  const {act,value} = button.dataset;
  try {
    switch (act) {
      case "page": navigate(value); break;
      case "pending": navigate("orders"); state.orderTab = "pending"; render(); break;
      case "range": state.range = value; render(); root.querySelector('.segmented .selected')?.focus(); break;
      case "project-category":
        state.projectCategory = value;
        render();
        root.querySelector(".tabs button.active")?.focus();
        break;
      case "order-tab": state.orderTab = value; render(); break;
      case "member-tab": state.memberTab = value; render(); break;
      case "clear-search": {
        const input = button.parentElement.querySelector("input");
        input.value = "";
        updateSearch(input);
        input.focus();
        break;
      }
      case "menu": state.menu = !state.menu; render(); break;
      case "close": if (!root.querySelector("dialog [data-busy]")) closeModal(); break;
      case "refresh": await refresh(); if (state.person && !state.error) notify("数据已刷新"); break;
      case "logout": state.side = isManager() ? "manager" : "player"; await store.logout(); await enter(null); break;
      case "side": state.side = value; render(); break;
      case "demo": await enter(await store.enterDemo(state.side)); break;
      case "password": {
        const input = button.parentElement.querySelector("input");
        input.type = input.type === "password" ? "text" : "password";
        button.setAttribute("aria-label",input.type === "password" ? "显示密码" : "隐藏密码");
        break;
      }
      case "project":
      case "custom-range":
      case "person":
      case "review":
      case "person-detail":
      case "boss-detail":
        modalTrigger = {act,value}; state.modal = {type:act,id:value}; render(); break;
      case "delete-project":
      case "delete-order":
      case "delete-person":
        if (!isManager()) break;
        modalTrigger = {act,value}; state.modal = {type:act,id:value}; render(); break;
      case "reject":
        if (!window.confirm("确定驳回这条报备？")) break;
        button.disabled = true;
        await store.reject(value);
        await refresh(false);
        closeModal();
        notify("报备已驳回");
        break;
    }
  } catch (error) {
    button.disabled = false;
    notify(errorText(error),true);
  }
});

root.addEventListener("input",event=>{
  const input = event.target, form = input.form;
  if (input.dataset.tableSearch) {
    updateSearch(input);
    return;
  }
  if (!form) return;
  const type = form.dataset.form;
  if ((type === "report" || type === "review") && input.name === "category") {
    const saved = type === "review" ? state.db.reports.find(item=>item.id === state.modal.id) : null;
    form.elements.projectId.innerHTML = projectOptions(input.value,saved);
    if (type === "review") form.elements.amount.value = "";
    root.querySelector(`#${type}-split`).innerHTML = commissionPreview(0);
  }
  if (type === "report" && input.name === "projectId") {
    const project = state.db.projects.find(item=>item.id === input.value);
    root.querySelector("#report-split").innerHTML = commissionPreview(project?.amount || 0);
  }
  if (type === "review") {
    if (input.name === "projectId") {
      const report = state.db.reports.find(item=>item.id === state.modal.id);
      const project = reportProject(input.value,report);
      form.elements.amount.value = project ? project.amount / 100 : "";
    }
    if (input.name === "amount" || input.name === "projectId") {
      root.querySelector("#review-split").innerHTML = commissionPreview(cents(form.elements.amount.value) || 0);
    }
  }
});
root.addEventListener("submit",async event=>{
  const form = event.target;
  event.preventDefault();
  if (form.dataset.busy) return;
  const values = Object.fromEntries(new FormData(form));
  const kind = form.dataset.form;
  const id = state.modal?.id;
  const deletion = kind === "delete" && deletions[state.modal?.type];
  const buttons = [...form.querySelectorAll("button")];
  form.dataset.busy = "true";
  buttons.forEach(button=>button.disabled = true);
  try {
    if (kind === "custom-range") {
      const {start,end} = values;
      if (!customPeriod(start,end)) throw new Error("请选择有效日期，结束日期应等于或晚于开始日期。");
      state.customDates = {start,end};
      state.range = "custom";
      closeModal();
      return;
    }
    if (kind === "login") {
      if (!values.account.trim()) throw new Error("请输入登录账号。");
      await enter(await store.login(values.account.trim(),values.password,state.side));
      return;
    }
    if (kind === "delete") {
      if (!isManager() || !deletion) throw new Error("仅店长可以删除此记录。");
      form.querySelector(".form-error").hidden = true;
      await store[deletion.method](id);
    }
    if (kind === "project") {
      const name = values.name.trim();
      if (!name) throw new Error("请输入项目名称。");
      if (!Object.hasOwn(projectCategories,values.category)) throw new Error("请选择项目分类。");
      await store.saveProject({id,name,category:values.category,amount:cents(values.amount),active:values.active === "yes"});
    }
    if (kind === "person") {
      const name = values.name.trim(), username = values.username.trim().toLowerCase();
      if (!name) throw new Error("请输入成员昵称。");
      await store.savePerson({id,name,username,role:values.role},values.password);
    }
    if (kind === "report" || kind === "review") {
      const boss = values.boss.trim(), at = parseClock(values.at);
      if (!boss || !Number.isFinite(at)) throw new Error("请填写老板昵称与接单时间。");
      if (kind === "report") {
        const project = reportProject(values.projectId);
        const reception = state.db.people.find(person=>person.id === values.receptionId);
        if (!project?.active || categoryOf(project) !== values.category) throw new Error("此项目不可报备，请重新选择项目。");
        const order = approvedOrder({boss,at},project,state.person,reception);
        const {boss:bossName,at:orderAt,projectId,projectName,amount,playerId,playerName,receptionId,receptionName} = order;
        await store.submit({boss:bossName,at:orderAt,projectId,projectName,amount,playerId,playerName,receptionId,receptionName,submittedAt:Date.now()});
      } else {
        const saved = state.db.reports.find(item=>item.id === id);
        const project = reportProject(values.projectId,saved);
        if (!saved || !project) throw new Error("报备或项目已更新，请刷新后再试。");
        const player = reviewMember(values.playerId,"player",saved);
        const reception = reviewMember(values.receptionId,"reception",saved);
        const adjusted = {...project,amount:cents(values.amount)};
        await store.approve(id,approvedOrder({boss,at},adjusted,player,reception));
      }
    }
    await refresh(false);
    if (kind === "report") form.reset();
    if (state.modal) closeModal();
    else render();
    notify(deletion ? `${deletion.label}已删除` :
      {project:"项目已保存",person:"账号已保存",report:"报备已提交，等待店长审核",review:"订单已通过并入账"}[kind]);
  } catch (error) {
    const inline = form.querySelector(".form-error");
    if (inline) {
      inline.textContent = errorText(error);
      inline.hidden = false;
    } else notify(errorText(error),true);
  } finally {
    delete form.dataset.busy;
    buttons.forEach(button=>button.disabled = false);
  }
});

try {
  const explicitDemo = new URLSearchParams(location.search).get("demo") === "1";
  store = firebaseConfig && !explicitDemo ? await (await import("./firebase-store.js")).firebaseStore() : demoStore();
  await store.observe(enter);
} catch (error) {
  root.innerHTML = `<div class="loading">${e(errorText(error))} <button class="secondary" id="reload">重试</button></div>`;
  root.querySelector("#reload").addEventListener("click",()=>location.reload());
}
