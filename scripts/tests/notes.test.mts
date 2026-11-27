import assert from "node:assert/strict";
const store = new Map<string,string>();
(globalThis as any).window = { localStorage: { getItem:(k:string)=>store.get(k)??null, setItem:(k:string,v:string)=>{store.set(k,v)}, removeItem:(k:string)=>{store.delete(k)} }, addEventListener(){}, removeEventListener(){} };
const n = await import("../../src/lib/notes.ts");
// empty
assert.equal(n.parseNotes(null).state.notes.length,0);
// create / persist
const a = n.createNote({title:"  Python sikllar ",content:"for i in range(3)",subjectId:"s-x"}); assert.ok(a.ok);
await new Promise(r=>setTimeout(r,5));
const b = n.createNote({title:"O‘zbek tarixi",content:"1991-yil mustaqillik",subjectId:null}); assert.ok(b.ok);
let raw = store.get(n.NOTES_KEY)!; assert.equal(n.parseNotes(raw).state.notes.length,2);
assert.equal(n.parseNotes(raw).state.notes[1].title,"Python sikllar");
// empty rejected
assert.equal(n.createNote({title:" ",content:"  ",subjectId:null}).ok,false);
// update keeps createdAt, bumps updatedAt only on change
const a1:any = a; await new Promise(r=>setTimeout(r,5));
const u = n.updateNote(a1.note.id,{title:"Python sikllar",content:"for i in range(3)",subjectId:"s-x"}); assert.ok(u.ok); assert.equal((u as any).note.updatedAt,a1.note.updatedAt);
const u2:any = n.updateNote(a1.note.id,{title:"Python sikllar 2",content:"x",subjectId:null}); assert.ok(u2.ok); assert.equal(u2.note.createdAt,a1.note.createdAt); assert.notEqual(u2.note.updatedAt,a1.note.updatedAt);
// search with apostrophe variants
const all = n.parseNotes(store.get(n.NOTES_KEY)!).state.notes;
assert.equal(n.searchNotes(all,"o'zbek").length,1); assert.equal(n.searchNotes(all,"MUSTAQILLIK 1991").length,1); assert.equal(n.searchNotes(all,"yo‘q").length,0);
// sort
assert.equal(n.sortNotes(all,"newest")[0].title,"O‘zbek tarixi"); assert.equal(n.sortNotes(all,"oldest")[0].title,"Python sikllar 2");
// delete
assert.ok(n.deleteNote(a1.note.id)); assert.equal(n.parseNotes(store.get(n.NOTES_KEY)!).state.notes.length,1);
// corrupted JSON -> empty + recovered + backup, no throw
store.set(n.NOTES_KEY,"{not json"); 
const r1 = n.parseNotes(store.get(n.NOTES_KEY)!); assert.equal(r1.state.notes.length,0); assert.ok(r1.damaged);
// partially invalid entries: valid kept, invalid dropped, flagged
store.set(n.NOTES_KEY, JSON.stringify({version:1,notes:[{id:"1",title:"ok",content:"c",subjectId:null,createdAt:"2026-01-01T00:00:00Z",updatedAt:"2026-01-01T00:00:00Z"},{id:"2",title:5},{id:"1",title:"dup",content:"",subjectId:null,createdAt:"2026-01-01T00:00:00Z",updatedAt:"2026-01-01T00:00:00Z"},null,"x"]}));
const r2 = n.parseNotes(store.get(n.NOTES_KEY)!); assert.equal(r2.state.notes.length,1); assert.ok(r2.damaged);
// wrong shapes
for (const bad of ["[]","123","null",'{"notes":5}','"str"']) assert.equal(n.parseNotes(bad).state.notes.length,0);
// store-level: read() with corrupted storage backs up original once and create does not lose it
store.set(n.NOTES_KEY,"{broken"); 
const c = n.createNote({title:"yangi",content:"",subjectId:null}); assert.ok(c.ok);
assert.equal(store.get(n.NOTES_BACKUP_KEY),"{broken","damaged data must be backed up before being overwritten");
assert.equal(n.parseNotes(store.get(n.NOTES_KEY)!).state.notes.length,1);
console.log("notes lib: all assertions passed");
