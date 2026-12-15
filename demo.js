import { approvedOrder, period } from "./domain.js";
const manager = {id:"m1", name:"时序店长", username:"manager", role:"manager", password:"demo123"};
const initial = {
  people: [manager,
    {id:"r1",name:"小鹿",username:"deer",role:"reception",password:"demo123"},
    {id:"r2",name:"琉璃",username:"liuli",role:"reception",password:"demo123"},
    {id:"p1",name:"星奈",username:"xingnai",role:"player",password:"demo123"},
    {id:"p2",name:"阿澈",username:"ache",role:"player",password:"demo123"},
    {id:"p3",name:"晚柠",username:"wanning",role:"player",password:"demo123"},
    {id:"p4",name:"桃枝",username:"taozhi",role:"player",password:"demo123"},
  ],
  projects: [
    {id:"j1",name:"游戏陪玩 · 标准局",category:"game",amount:8800,active:true},
    {id:"j2",name:"语音陪伴 · 1 小时",category:"voice",amount:12000,active:true},
    {id:"j3",name:"双排上分 · 进阶局",category:"game",amount:18000,active:true},
    {id:"j4",name:"游戏陪玩 · 包段",category:"game",amount:26000,active:true},
  ],
  orders: [], reports: [],
};
const bosses = ["奶芙","Kiki","余温","薄荷汽水","小七","Nora","橘子海","山茶"];
const [midnight] = period("today");
const [month] = period("month");
function makeOrder(day, i, id) {
  const player = initial.people[[3,4,1,5,6,3,4,2][i % 8]];
  const reception = initial.people[player.id === "r1" ? 2 : player.id === "r2" ? 1 : 1 + i % 2];
  const project = initial.projects[i % 4];
  return {id, ...approvedOrder({boss:bosses[i % bosses.length],at:day + Math.min(22, 9 + i) * 3600000 + (i * 7 % 60) * 60000}, project, player, reception)};
}
for (let offset = 0; offset < Math.max(12, Math.round((midnight - month) / 86400000) + 1); offset++) {
  const quantity = [8,10,6,9,4,7,3,6,4,7,5,3][offset % 12];
  for (let i = 0; i < quantity; i++) initial.orders.push(makeOrder(midnight - offset * 86400000, i, `d-${offset}-${i}`));
}
initial.reports = [1,2,3].map((i) => ({
  id:`pending-${i}`, boss:bosses[i], projectId:initial.projects[i].id,
  projectName:initial.projects[i].name, amount:initial.projects[i].amount,
  playerId:initial.people[i + 2].id, playerName:initial.people[i + 2].name,
  receptionId:i === 1 ? "r1" : "r2", receptionName:i === 1 ? "小鹿" : "琉璃",
  at:midnight + (i + 12)*3600000, submittedAt:Date.now(),
}));
const key = "shixu-demo-v1";
const session = "shixu-demo-person";
export function demoStore() {
  const read = () => {
    try { return JSON.parse(localStorage.getItem(key)) || structuredClone(initial); }
    catch { return structuredClone(initial); }
  };
  const save = db => localStorage.setItem(key, JSON.stringify(db));
  const current = () => {
    const id = sessionStorage.getItem(session);
    return id === "signed-out" ? null : read().people.find(person=>person.id === (id || manager.id)) || null;
  };
  return {
    demo:true, observe: callback => callback(current()),
    async login(account, password, side) {
      const person = read().people.find(person=>person.username === account.toLowerCase() && person.password === password);
      if (!person || (person.role === "manager") !== (side === "manager")) throw new Error("账号、密码或登录身份不匹配。");
      sessionStorage.setItem(session, person.id);
      return person;
    },
    async logout() { sessionStorage.setItem(session, "signed-out"); },
    async enterDemo(side) {
      const people = read().people;
      const person = side === "manager" ? manager : people.find(person=>person.id === "r1") ||
        people.find(person=>person.role !== "manager");
      if (!person) throw new Error("当前没有可用的演示成员账号。");
      sessionStorage.setItem(session, person.id);
      return person;
    },
    async load(person) {
      const db = read();
      if (!db.people.some(item=>item.id === person.id)) {
        sessionStorage.setItem(session,"signed-out");
        throw Object.assign(new Error("此账号的俱乐部访问权限已取消。"),{code:"club/member-removed"});
      }
      const staff = person.role === "manager";
      return {
        people:db.people.map(({password,...profile})=>profile),
        projects:db.projects,
        orders:db.orders.filter(order=>staff || order.participants.includes(person.id)),
        reports:db.reports.filter(report=>staff || report.playerId === person.id),
      };
    },
    async saveProject(project) {
      const db = read();
      if (project.id && !db.projects.some(item=>item.id === project.id)) throw new Error("该项目已删除，请刷新列表。");
      const id = project.id || crypto.randomUUID();
      db.projects = [...db.projects.filter(item=>item.id !== id), {...project,id}];
      save(db);
    },
    async savePerson(profile, password) {
      const db = read();
      if (db.people.some(person=>person.username === profile.username && person.id !== profile.id)) throw new Error("此账号已被使用。");
      const old = db.people.find(person=>person.id === profile.id);
      if (profile.id && !old) throw new Error("该成员已删除，请刷新列表。");
      db.people = [...db.people.filter(person=>person.id !== profile.id),
        {...profile,id:profile.id || crypto.randomUUID(),password:password || old?.password}];
      save(db);
    },
    async deleteProject(id) {
      const db = read();
      db.projects = db.projects.filter(project=>project.id !== id);
      save(db);
    },
    async deleteOrder(id) {
      const db = read();
      db.orders = db.orders.filter(order=>order.id !== id);
      save(db);
    },
    async deletePerson(id) {
      const db = read();
      db.people = db.people.filter(person=>person.id !== id || person.role === "manager");
      save(db);
    },
    async submit(report) {
      const db = read();
      db.reports.push({...report,id:crypto.randomUUID()});
      save(db);
    },
    async approve(id, order) {
      const db = read();
      if (!db.reports.some(report=>report.id === id)) throw new Error("此报备已处理。");
      db.reports = db.reports.filter(report=>report.id !== id);
      db.orders.push({...order,id});
      save(db);
    },
    async reject(id) {
      const db = read();
      db.reports = db.reports.filter(report=>report.id !== id);
      save(db);
    },
  };
}
