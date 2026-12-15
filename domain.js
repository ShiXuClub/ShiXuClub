export const timeZone = "Asia/Shanghai";
const dayMs = 86400000;
const shiftMs = 8 * 3600000;
export const roles = { manager: "店长", reception: "接待", player: "陪玩" };
export const ranges = { today: "今日", week: "本周", month: "本月" };
export const projectCategories = {
  game: "游戏类", voice: "语聊类", song: "歌单类", other: "其他", gift: "礼物区", naming: "冠名区",
};
export const categoryOf = project => Object.hasOwn(projectCategories,project?.category) ? project.category : "other";

export function customPeriod(start, end) {
  const midnight = date => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return NaN;
    const at = Date.parse(date + "T00:00:00+08:00");
    return Number.isFinite(at) && clockValue(at).slice(0,10) === date ? at : NaN;
  };
  const from = midnight(start), last = midnight(end);
  return from <= last ? [from,last + dayMs] : null;
}

export function period(range, now = Date.now()) {
  if (typeof range === "object") return customPeriod(range.start,range.end);
  const local = new Date(now + shiftMs);
  const y = local.getUTCFullYear(), m = local.getUTCMonth(), d = local.getUTCDate();
  const midnight = Date.UTC(y, m, d) - shiftMs;
  if (range === "today") return [midnight, midnight + dayMs];
  if (range === "week") {
    const monday = midnight - (local.getUTCDay() + 6) % 7 * dayMs;
    return [monday, monday + 7 * dayMs];
  }
  return [Date.UTC(y, m, 1) - shiftMs, Date.UTC(y, m + 1, 1) - shiftMs];
}
export function filterPeriod(orders, range) {
  const [from, to] = period(range);
  return orders.filter(order => order.at >= from && order.at < to);
}
export function split(amount) {
  const team = Math.floor(amount * 15 / 100);
  const reception = team;
  return { team, reception, player: amount - team - reception };
}
export const money = (value = 0) => "¥" + (value / 100).toLocaleString("zh-CN", {minimumFractionDigits: 2, maximumFractionDigits: 2});
export const number = value => value.toLocaleString("zh-CN");
export function earnings(order, viewer) {
  if (viewer.role === "manager") return order.team;
  return (order.playerId === viewer.id ? order.player : 0) + (order.receptionId === viewer.id ? order.reception : 0);
}
export function stats(orders, viewer) {
  const manager = viewer.role === "manager";
  return orders.reduce((result, order) => {
    result.amount += order.amount;
    result.team += order.team;
    if (manager || order.receptionId === viewer.id) result.reception += order.reception;
    if (manager || order.playerId === viewer.id) result.player += order.player;
    result.earned += earnings(order, viewer);
    return result;
  }, { count: orders.length, amount: 0, team: 0, reception: 0, player: 0, earned: 0 });
}
export const clockValue = at => new Date(at + shiftMs).toISOString().slice(0, 16);
export const parseClock = value => Date.parse(value + ":00+08:00");
export const dateTime = at => clockValue(at).replace("T", " ");
export const dateLabel = at => new Intl.DateTimeFormat("zh-CN", {timeZone, year:"numeric", month:"long", day:"numeric", weekday:"long"}).format(at).replace(/(?=星期)/, " · ");
export const cents = value => Math.round(Number(value) * 100);
export function approvedOrder(report, project, player, reception) {
  if (!project || !player || !reception || player.id === reception.id || !["player","reception"].includes(player.role) || reception.role !== "reception") {
    throw new Error("请选择不同的陪玩与接待账号。");
  }
  return {
    boss: report.boss, projectId: project.id, projectName: project.name, at: report.at, amount: project.amount,
    playerId: player.id, playerName: player.name, receptionId: reception.id, receptionName: reception.name,
    participants: [player.id, reception.id], ...split(project.amount), approvedAt: Date.now(),
  };
}
