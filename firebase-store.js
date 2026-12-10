import { firebaseConfig, accountDomain } from "./firebase-config.js";
const version = "12.6.0";
const sdk = component => import(`https://www.gstatic.com/firebasejs/${version}/firebase-${component}.js`);

export async function firebaseStore() {
  const [apps, authSdk, fs] = await Promise.all([sdk("app"),sdk("auth"),sdk("firestore")]);
  const app = apps.initializeApp(firebaseConfig);
  const auth = authSdk.getAuth(app);
  const db = fs.getFirestore(app);
  const doc = (name, id) => fs.doc(db, name, id);
  const collection = name => fs.collection(db, name);
  const email = account => account.includes("@") ? account.toLowerCase() : `${account.toLowerCase()}@${accountDomain}`;
  async function profile(user) {
    if (!user) return null;
    const snapshot = await fs.getDoc(doc("people", user.uid));
    if (!snapshot.exists()) return null;
    return {...snapshot.data(), id:snapshot.id};
  }
  async function entries(name, filters = []) {
    const snapshot = await fs.getDocs(fs.query(collection(name), ...filters));
    return snapshot.docs.map(item=>({...item.data(),id:item.id}));
  }
  return {
    demo:false,
    async observe(callback) {
      await auth.authStateReady();
      callback(await profile(auth.currentUser));
    },
    async login(account, password, side) {
      const credential = await authSdk.signInWithEmailAndPassword(auth, email(account), password);
      try {
        const person = await profile(credential.user);
        if (!person) throw new Error("此账号没有俱乐部访问权限，请联系店长。");
        if ((person.role === "manager") === (side === "manager")) return person;
        throw new Error("此账号未分配该登录身份，请联系店长。");
      } catch (error) {
        await authSdk.signOut(auth);
        throw error;
      }
    },
    async logout() { await authSdk.signOut(auth); },
    async load(person) {
      try {
        const manager = person.role === "manager";
        const [people,projects,orders,reports] = await Promise.all([
          entries("people"), entries("projects"),
          entries("orders",manager ? [] : [fs.where("participants","array-contains",person.id)]),
          entries("reports",manager ? [] : [fs.where("playerId","==",person.id)]),
        ]);
        return {people,projects,orders,reports};
      } catch (error) {
        if (error.code !== "permission-denied" || !auth.currentUser) throw error;
        const snapshot = await fs.getDocFromServer(doc("people",person.id));
        if (snapshot.exists()) throw error;
        await authSdk.signOut(auth);
        throw Object.assign(new Error("此账号的俱乐部访问权限已取消。"),{code:"club/member-removed"});
      }
    },
    async saveProject({id,...project}) {
      if (id) await fs.updateDoc(doc("projects",id),project);
      else await fs.addDoc(collection("projects"),project);
    },
    async deleteProject(id) { await fs.deleteDoc(doc("projects",id)); },
    async deleteOrder(id) { await fs.deleteDoc(doc("orders",id)); },
    async deletePerson(id) { await fs.deleteDoc(doc("people",id)); },
    async savePerson({id,...data}, password) {
      if (id) {
        await fs.updateDoc(doc("people",id),{name:data.name,role:data.role});
        return;
      }
      const secondary = apps.initializeApp(firebaseConfig,`provision-${crypto.randomUUID()}`);
      try {
        const secondaryAuth = authSdk.getAuth(secondary);
        await authSdk.setPersistence(secondaryAuth, authSdk.inMemoryPersistence);
        const {user} = await authSdk.createUserWithEmailAndPassword(secondaryAuth,email(data.username),password);
        try {
          await fs.setDoc(doc("people", user.uid), data);
        } catch (error) {
          // A successful server write can outlive its acknowledgement. Check before rollback.
          let existing;
          try { existing = await fs.getDocFromServer(doc("people",user.uid)); }
          catch { throw new Error("暂时无法确认账号是否已创建，请刷新成员列表后检查。"); }
          if (existing.exists()) return;
          await authSdk.deleteUser(user);
          throw error;
        }
      } finally {
        await apps.deleteApp(secondary);
      }
    },
    async submit(report) { await fs.addDoc(collection("reports"),report); },
    async approve(id, order) {
      await fs.runTransaction(db, async transaction => {
        const pending = await transaction.get(doc("reports",id));
        if (!pending.exists()) throw new Error("此报备已处理，刷新后即可查看。");
        transaction.set(doc("orders",id), order);
        transaction.delete(doc("reports",id));
      });
    },
    async reject(id) {
      await fs.runTransaction(db, async transaction => {
        const pending = await transaction.get(doc("reports",id));
        if (!pending.exists()) throw new Error("此报备已处理，刷新后即可查看。");
        transaction.delete(doc("reports",id));
      });
    },
  };
}
