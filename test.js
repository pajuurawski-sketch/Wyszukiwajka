const C=require('./core.js');
const assert=require('assert');
// tekst
let it=C.textToItems("1. W-0001 wtrysk\n2. T-00315-01\n3. 6384828 left perforation\n\n- 12345-A  element montażowy\nwtrysk W-0009\nT-1;nazwa ze średnikiem");
console.log(it);
assert.deepStrictEqual(it[0],{code:'W-0001',name:'wtrysk'});
assert.deepStrictEqual(it[1],{code:'T-00315-01',name:''});
assert.deepStrictEqual(it[2],{code:'6384828',name:'left perforation'});
assert.strictEqual(it[3].code,'12345-A');
assert.strictEqual(it[4].code,'W-0009');
// wiersze Excela
let r=C.rowsToItems([["Indeks","Nazwa"],[1,"W-0001","wtrysk"],["2","T-00315-01",""],["6384828","left perforation"],["315","bolt M8"],["","",""]]);
console.log(r);
assert.strictEqual(r.length,4); assert.strictEqual(r[3].code,'315');
assert.deepStrictEqual(r[0],{code:'W-0001',name:'wtrysk'});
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
console.log('OK');
