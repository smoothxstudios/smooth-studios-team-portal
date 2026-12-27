import assert from 'node:assert/strict';
import {build} from 'esbuild';
await build({entryPoints:['lib/shot-order.ts','lib/shot-list.ts','lib/shot-filters.ts'],bundle:true,platform:'node',format:'esm',outdir:'.work/shot-order-test'});
const {placeShotAtNumber,placeShotAtOrder}=await import('../.work/shot-order-test/shot-order.js');
const {blankShot}=await import('../.work/shot-order-test/shot-list.js');
const shots=Array.from({length:14},(_,i)=>({...blankShot(),number:String(i+1),order:i+1,description:'Action '+(i+1),references:[{id:'reference-'+i,name:'Frame '+i,caption:'Keep this reference'}],values:{notes:'Saved notes '+i},status:i===5?'Complete':'Planned'}));
const before=structuredClone(shots);
const numbers=s=>s.slice().sort((a,b)=>Number(a.number)-Number(b.number));
function verify(result,source){
 assert.equal(new Set(result.map(s=>s.id)).size,result.length);
 for(const scene of new Set(result.map(s=>s.scene))){assert.deepEqual(numbers(result.filter(s=>s.scene===scene)).map(s=>s.number),result.filter(s=>s.scene===scene).map((_,i)=>String(i+1)));}
 for(const shot of source){const saved=result.find(s=>s.id===shot.id);assert.ok(saved);for(const field of ['description','references','values','status'])assert.deepEqual(saved[field],shot[field]);}
 assert.deepEqual(result.map(s=>s.order),result.map((_,i)=>i+1));
}
let moved=placeShotAtNumber(shots,{...shots[13],number:'10'});
verify(moved,shots);
assert.equal(moved[9].id,shots[13].id);assert.equal(moved[9].number,'10');
assert.deepEqual(moved.slice(10).map(s=>s.id),shots.slice(9,13).map(s=>s.id));
assert.deepEqual(moved.slice(10).map(s=>s.number),['11','12','13','14']);
moved=placeShotAtNumber(shots,{...shots[0],number:'14'});verify(moved,shots);assert.equal(moved[13].id,shots[0].id);
const fresh={...blankShot(shots),number:'10',description:'Inserted coverage'};
const inserted=placeShotAtNumber(shots,fresh);verify(inserted,shots);assert.equal(inserted[9].id,fresh.id);assert.equal(inserted[14].id,shots[13].id);
const appended=placeShotAtNumber(shots,{...fresh,number:'99999'});verify(appended,shots);assert.equal(appended[14].id,fresh.id);assert.equal(appended[14].number,'15');
const leading=placeShotAtNumber(shots,{...shots[13],number:' 01 '});verify(leading,shots);assert.equal(leading[0].id,shots[13].id);
const second=Array.from({length:2},(_,i)=>({...blankShot([], '2'),number:String(i+1),order:i+15}));
const across=placeShotAtNumber([...shots,...second],{...shots[13],scene:'2',number:'1'});verify(across,[...shots,...second]);assert.deepEqual(across.filter(s=>s.scene==='2').map(s=>s.id),[shots[13].id,...second.map(s=>s.id)]);
const other={...blankShot([], '3'),number:'19',order:17};
const isolated=placeShotAtNumber([...shots,...second,other],{...shots[13],number:'4'});assert.equal(isolated.find(s=>s.id===other.id).number,'19');assert.deepEqual(isolated.filter(s=>s.scene==='2').map(s=>s.number),['1','2']);
const sparse=[{...shots[0],number:'1'},{...shots[1],number:'5'},{...shots[2],number:'12'}];
const closed=placeShotAtNumber(sparse,{...shots[2],number:'2'});assert.deepEqual(closed.map(s=>s.number),['1','2','3']);
const manual=placeShotAtNumber(shots,{...shots[13],number:'10',order:2});assert.equal(manual.find(s=>s.id===shots[13].id).order,2);
verify(manual,shots);
for(const order of [1,2,10,14,100000]){
 const reordered=placeShotAtOrder(shots,{...shots[0],order});
 assert.equal(reordered[Math.min(order,14)-1].id,shots[0].id);verify(reordered,shots);
 assert.deepEqual(reordered.slice().sort((a,b)=>Number(a.number)-Number(b.number)).map(s=>s.id),shots.map(s=>s.id));
}
const orderOnly=placeShotAtNumber(shots,{...shots[0],order:10});assert.equal(orderOnly[9].id,shots[0].id);verify(orderOnly,shots);
for(const order of [0,-1,1.5,NaN,100001])assert.throws(()=>placeShotAtOrder(shots,{...shots[0],order}),/whole shooting order/);
const noteEdit=placeShotAtNumber(shots,{...shots[3],description:'Edited action only'});assert.deepEqual(noteEdit.map(s=>[s.id,s.number,s.order]),shots.map(s=>[s.id,s.number,s.order]));
const legacy={...shots[0],number:'1A'};assert.equal(placeShotAtNumber([legacy],{...legacy,description:'Legacy note edit'})[0].number,'1A');
for(const number of ['','0','-1','1.5','1A','9007199254740992'])assert.throws(()=>placeShotAtNumber(shots,{...fresh,number}),/whole shot number/);
assert.deepEqual(shots,before,'Reordering never mutates the open project before Save succeeds.');
console.log('Shot numbering checks passed: 14 to 10, moving later, insertion at occupied numbers, end placement, leading zeros, cross-scene moves, gap closure, preserved IDs/content, explicit filming order, and invalid positions.');

const {
  DEFAULT_SHOT_FILTERS: defaults, STORY_ORDER, SHOOTING_ORDER,
  selectShots, hasShotFilters, summarizeShots,
} = await import('../.work/shot-order-test/shot-filters.js');

const coverage = [
  { ...shots[0], scene: '10', number: '1', status: 'Skipped', duration: 99, values: { location: 'Park' } },
  { ...shots[1], scene: '2', number: '11', status: 'Complete', duration: 8, values: { location: 'Alley', gear: 'Blue gel' } },
  { ...shots[2], scene: '2', number: '3', duration: 3, values: { location: 'Alley' } },
  { ...shots[3], scene: '10', number: '2', duration: 5, values: {} },
];
const original = structuredClone(coverage);
const selected = (patch, order = STORY_ORDER) =>
  selectShots(coverage, { ...defaults, ...patch }, order).map(shot => shot.order);
assert.deepEqual(selected({}), [3, 2, 1, 4]);
assert.deepEqual(selected({}, SHOOTING_ORDER), [1, 2, 3, 4]);
assert.deepEqual(selected({ scene: '2', query: 'bLuE', location: 'Alley', status: 'Complete', priority: coverage[1].priority }), [2]);
assert.deepEqual(selected({ query: 'Blue', location: 'Park' }), []);
assert.deepEqual(selected({ query: 'Action 3' }), [3]);
assert.deepEqual(selected({ query: '11' }), [2]);
assert.deepEqual(selected({ priority: 'unavailable' }), []);
assert.deepEqual(selected({ status: 'Skipped' }), [1]);
assert.equal(hasShotFilters(defaults), false);
for (const key of Object.keys(defaults)) assert.equal(hasShotFilters({ ...defaults, [key]: 'other' }), true);
const details = summarizeShots([coverage[2], coverage[0], coverage[3], coverage[1]]);
assert.deepEqual(details.scenes, ['2', '10']);
assert.deepEqual(details.locations, ['Alley', 'Park']);
assert.equal(details.sceneCounts.get('2'), 2);
assert.equal(details.completed, 1);
assert.equal(details.duration, 16);
assert.equal(details.firstShotId, coverage[0].id);
assert.equal(details.lastShotId, coverage[3].id);
assert.equal(summarizeShots([]).firstShotId, undefined);
assert.equal(summarizeShots([]).duration, 0);
assert.deepEqual(coverage, original);
console.log('Shot filters, search, scene counts, duration and project-wide move limits passed.');
