import { describe, expect, it } from 'vitest';
import { SHIP_BRIEF, SHIP_REFERENCE } from './ship-of-theseus';
import { groupTopicsByHierarchy } from '../lib/catalog';
describe('Ship of Theseus content registration',()=>{
 it('declares competing criteria and explicit approximations',()=>{expect(SHIP_BRIEF.details.length).toBeGreaterThanOrEqual(3);expect(SHIP_REFERENCE.approximations).toContain('not objective identity probabilities');expect(SHIP_REFERENCE.sources?.length).toBeGreaterThanOrEqual(3); expect(SHIP_REFERENCE.formulas[0]?.latex).toContain('n_{\\rm replaced}}{20}')});
 it('registers the requested three-tier hierarchy from topic data',()=>{const tree=groupTopicsByHierarchy([{id:'ship-of-theseus',data:{title:'Ship of Theseus',field:'Philosophy',category:'Metaphysics / Identity',tags:[],summary:'x',related:[],status:'available' as const,difficulty:'introductory' as const,order:1}}]);expect(tree[0]?.field).toBe('Philosophy');expect(tree[0]?.categories[0]?.category).toBe('Metaphysics / Identity')});
});
