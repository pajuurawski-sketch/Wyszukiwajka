const C=require('./core.js');
const assert=require('assert');
// tekst
let it=C.textToItems("1. W-0001 wtrysk\n2. T-00315-01\n3. 6384828 left perforation\n\n- 12345-A  element montażowy\nwtrysk W-0009\nT-1;nazwa ze średnikiem");
console.log(it);
assert.deepStrictEqual(it[0],{code:'W-0001',name:'wtrysk',no:'1'});
assert.deepStrictEqual(it[1],{code:'T-00315-01',name:'',no:'2'});
assert.deepStrictEqual(it[2],{code:'6384828',name:'left perforation',no:'3'});
assert.strictEqual(it[3].code,'12345-A');
assert.strictEqual(it[4].code,'W-0009');
// wiersze Excela
let r=C.rowsToItems([["Indeks","Nazwa"],[1,"W-0001","wtrysk"],["2","T-00315-01",""],["6384828","left perforation"],["315","bolt M8"],["","",""]]);
console.log(r);
assert.strictEqual(r.length,4); assert.strictEqual(r[3].code,'315');
assert.deepStrictEqual(r[0],{code:'W-0001',name:'wtrysk',no:'1'});
// csv
let csv=C.parseCSV('\uFEFFkod;nazwa\r\nW-0001;"wtrysk; duży"\r\n6384828;left perforation\r\n');
console.log(csv); console.log(C.rowsToItems(csv));
// szukanie
const items=[{code:'W-0001',name:'wtrysk'},{code:'T-00315-01',name:''},{code:'6384828',name:'left perforation'},{code:'T-00316',name:'Łożysko'}].map(C.prepareItem);
assert.strictEqual(C.search(items,'w0001')[0].it.code,'W-0001');
assert.strictEqual(C.search(items,'W 0001')[0].it.code,'W-0001');
assert.strictEqual(C.search(items,'lozysko')[0].it.code,'T-00316');
assert.strictEqual(C.search(items,'perf left')[0].it.code,'6384828');
assert.strictEqual(C.search(items,'t-003').length,2);
// OCR
let m=C.ocrMatch(items,"Zlecenie\nT-OO315-O1 \nIeft perforation\nW-0OO1");
console.log(m.map(x=>[x.it.code,x.score]));
assert.ok(m.find(x=>x.it.code==='T-00315-01'&&x.score>=85));
assert.ok(m.find(x=>x.it.code==='W-0001'&&x.score>=85));
m=C.ocrMatch(items,"T 00315 01");
console.log(m.map(x=>[x.it.code,x.score]));
assert.ok(m.find(x=>x.it.code==='T-00315-01'));
// nagłówki kolumn: lp / indeks / nazwa / ilość
let h=C.rowsToItems([["Lp.","Indeks","Nazwa","Ilość zamówiona","j.m."],["1","W-0001","wtrysk","10,5","szt"],["2","T-00315-01","","4","szt"],["3","","tylko nazwa","2","szt"]]);
console.log(h);
assert.deepStrictEqual(h[0],{code:'W-0001',name:'wtrysk',no:'1',qtyOrd:10.5});
assert.strictEqual(h[1].qtyOrd,4); assert.strictEqual(h[2].name,'tylko nazwa');
// ten sam indeks w dwóch pozycjach zamówienia zostaje (różne lp)
assert.strictEqual(C.textToItems("1. W-0001 wtrysk\n2. W-0001 wtrysk").length,2);
// szukanie po numerze pozycji
const li=C.textToItems("1. W-0001 wtrysk\n12. T-00315-01\n3. 6384828 left perforation").map(C.prepareItem);
assert.strictEqual(C.search(li,'#12')[0].it.code,'T-00315-01');
assert.strictEqual(C.search(li,'#12').length,1);
assert.strictEqual(C.search(li,'lp 3')[0].it.code,'6384828');
assert.strictEqual(C.search(li,'12')[0].it.code,'T-00315-01');
// ilość z WZ w tekście OCR
assert.strictEqual(C.guessQty("W-0001 wtrysk 24 szt\nT-00315-01 5 kpl", li[0]),24);
assert.strictEqual(C.guessQty("W-0001 wtrysk", li[0]),null);
// raport
li[0].done=true; li[0].qtyOrd=10; li[0].qty=6; li[1].done=true; li[1].qtyOrd=2; li[1].qty=2;
const rep=C.buildReport(li);
assert.strictEqual(rep.partial.length,1); assert.strictEqual(rep.ok.length,1); assert.strictEqual(rep.missing.length,1); assert.strictEqual(rep.checked,2);
assert.strictEqual(C.fmtQty(10.5),'10,5');
// lista z sekcjami (jak w Wordzie)
const doc = ["DREWNO / LAKIERNIA MOKRA:","","1. 0718207_Carcas back black_1szt / 38","2. 0706339_front drawer 02_1szt / 38","13. 0656609_Header body _1szt / 40","14. 0654907_Left side board_1szt","21. 0654798_Carcass body corner _2szt / 80 + 2 PSP","METAL:","22. 0654794_Golden body vertical beam _1szt / 39"].join("\n");
const sd = C.textToItems(doc);
console.log(sd);
assert.strictEqual(sd.length,6);
assert.deepStrictEqual(sd[0],{code:'0718207',name:'Carcas back black',no:'1',qtyOrd:1,unit:'szt',info:'38',sec:'DREWNO / LAKIERNIA MOKRA'});
assert.strictEqual(sd[1].name,'front drawer 02'); assert.strictEqual(sd[2].name,'Header body');
assert.strictEqual(sd[3].info,undefined); assert.strictEqual(sd[4].qtyOrd,2); assert.strictEqual(sd[4].info,'80 + 2 PSP');
assert.strictEqual(sd[5].sec,'METAL');
const gl = C.textToItems("METAL:\n17. 0931887.SLDPRT_Topper_1szt\nG1 GILOTYNA\n18. 1021968.SLDPRT_Visual no.5 paper graphic_1szt");
assert.strictEqual(gl.length,2); assert.strictEqual(gl[1].sec,'G1 GILOTYNA'); assert.strictEqual(gl[1].code,'1021968.SLDPRT');
const old=[{code:'0931887.SLDPRT',name:'Topper',no:'17',sec:'METAL'},{code:'G1',name:'GILOTYNA',sec:'METAL'},{code:'1021968.SLDPRT',name:'Visual',no:'18',sec:'METAL'},{code:'T-1',name:'x',no:'19',sec:'LASER'}].map(C.prepareItem);
assert.ok(C.fixMachineHeaders(old)); assert.strictEqual(old.length,3); assert.strictEqual(old[1].sec,'G1 GILOTYNA'); assert.strictEqual(old[2].sec,'LASER');
assert.strictEqual(C.textToItems("1. 0902687_Shelf metal bracket - POS 1-3_550 sztuk")[0].qtyOrd,550);
const nm=[{code:'0902687',name:'Shelf'},{code:'0928165',name:'Side'}].map(C.prepareItem);
assert.ok(C.ocrMatch(nm,'Part name 0902687 Shelf').find(x=>x.it.code==='0902687'&&x.score===100));
assert.ok(C.ocrMatch(nm,'0902B87').find(x=>x.it.code==='0902687'&&x.score>=85));
assert.ok(C.ocrMatch(nm,'0982687').find(x=>x.it.code==='0902687'&&x.score>=60));
const ov=[{code:'A-100',name:'a',qtyOrd:2},{code:'A-101',name:'b',qtyOrd:2}].map(C.prepareItem);
ov[0].done=true; ov[0].qty=5; ov[1].done=true; ov[1].qty=2;
const ro=C.buildReport(ov); assert.strictEqual(ro.over.length,1); assert.strictEqual(ro.ok.length,1); assert.strictEqual(ro.checked,2);
console.log('OK');
// szybki indeks OCR
{
  const ix=C.buildOcrIndex(items);
  let f=C.ocrMatchFast(ix,"Zlecenie\nT-OO315-O1 \nxx");
  assert.ok(f.find(x=>x.it.code==='T-00315-01'&&x.score===100));
  f=C.ocrMatchFast(ix,"nr6384828szt");
  assert.ok(f.find(x=>x.it.code==='6384828'&&x.score===90));
  assert.strictEqual(C.ocrMatchFast(ix,"nic tu nie ma 99999").length,0);
}
// pismo ręczne: pomyłki 1↔4 / 0↔6 dają „możliwe” trafienie (85), nie 100
{
  const it2=['0928166','1234567'].map(c=>C.prepareItem({code:c,name:''}));
  let r=C.ocrMatch(it2,"0928466");
  assert.ok(r.find(x=>x.it.code==='0928166'&&x.score===85));
  assert.ok(!r.find(x=>x.it.code==='1234567'));
  assert.ok(C.handClose('1234567','4234567'));
  assert.ok(!C.handClose('1234567','1234568'));
}
