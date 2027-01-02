import { art, type Actor, type Page, type Place } from './story'

type Piece = [string, number, number, number]
const edges: Record<Place, Piece[]> = {
  forest: [['forest-tree-left', -5, 98, 168], ['forest-tree-big', 974, 166, 230], ['forest-mushroom', 174, 451, 55]],
  flower: [['flower-oak1', -55, 170, 233], ['flower-cottage', 936, 252, 275], ['flower-fence', 850, 397, 335]],
  space: [['space-big1', -87, 243, 254], ['space-rocket', 965, 152, 197], ['space-crystal2', 900, 406, 114]],
  snow: [['snow-tree0', -24, 103, 175], ['snow-tree2', 1024, 180, 190], ['snow-igloo', 856, 298, 255]],
  beach: [['beach-palm1', -67, 88, 260], ['beach-palm2', 993, 199, 209], ['beach-castle', 886, 382, 170]],
  house: [['house-oak1', -74, 177, 240], ['house-house', 831, 123, 402], ['house-mailbox', 854, 386, 83]],
}
const distant: Partial<Record<Place, string>> = { forest: 'forest-far-trees', flower: 'flower-far-trees', snow: 'snow-far-trees', space: 'space-far-hills', house: 'house-far-trees' }

export function Scenery({ place, cover = false, game = false }: { place: Place; cover?: boolean; game?: boolean }) {
  const far = distant[place]
  return <div className={'fp-scenery' + (cover ? ' is-cover' : '')} key={place} aria-hidden="true">
    <img className="fp-land" src={art('stage-' + place)} alt="" />
    {far && <img className="fp-far" src={art('stage-' + far)} alt="" />}
    {cover ? <>
      <img className="fp-sun" src={art('place-sun')} alt="" />
      <img className="fp-rainbow" src={art('hint-rainbow')} alt="" />
      <img style={{ left: -70, bottom: 114, width: 251 }} src={art('stage-forest-tree-left')} alt="" />
      <img style={{ right: -125, bottom: 127, width: 352 }} src={art('stage-forest-tree-big')} alt="" />
      <img style={{ left: 194, bottom: 112, width: 95 }} src={art('stage-forest-mushroom')} alt="" />
      <img style={{ left: -13, bottom: 69, width: 243 }} src={art('stage-forest-bush1')} alt="" />
      <img style={{ right: -21, bottom: 75, width: 243 }} src={art('stage-forest-bush1')} alt="" />
      <img style={{ left: 86, bottom: 55, width: 290 }} src={art('stage-flower-flowers1')} alt="" />
      <img style={{ right: 79, bottom: 63, width: 280 }} src={art('stage-flower-flowers1')} alt="" />
    </> : edges[place].map(([name,x,y,w],n) => game && n === 2 ? null :
      <img key={name} alt="" src={art('stage-' + name)} style={{ left: x + (game ? (x > 600 ? 120 : -80) : 0), bottom: 112, width: w, maxHeight: 510 - y, opacity: game ? .75 : 1 }} />)}
    {!cover && <img style={{ left: 0, bottom: -4, width: '100%' }} src={art('stage-' + (place === 'house' ? 'flower' : place) + '-front')} alt="" />}
  </div>
}

export function Puppet({ actor, left, bottom = 65, size, flip = false }: { actor: Actor; left: number; size: number; bottom?: number; flip?: boolean }) {
  return <div className="fp-puppet" style={{ left, width: size, bottom, transform: flip ? 'scaleX(-1)' : undefined }}>
    <img src={actor.src} alt={actor.name} style={{ maxHeight: size * 1.08 }} />
  </div>
}

export function SceneCast({ page, hero, item, event }: { page: Page; hero: Actor; item?: Actor; event?: string }) {
  const hasFriend = !!page.friend
  const mystery = event?.includes('안개')
  return <div key={page.seed} className="fp-cast">
    {event && /강이|웅덩이|길이 뚝/.test(event) && <svg className="fp-stream" viewBox="0 0 1200 620"><path fill="#62b7d4" stroke="#d6f9ff" strokeWidth="7" d="M553 393q73 25 12 93t-80 144h281q-60-94-42-153t-99-84Z" /><path stroke="#edffff" fill="none" strokeWidth="6" strokeLinecap="round" d="M610 438q20 10 44 0m-72 113q22 9 47 1m19-55q15 5 38 0" /></svg>}
    {event && /별/.test(event) && [327, 585, 799].map((x, i) => <img className="fp-twinkle" key={x} src={art('hint-star')} alt="" style={{ left: x, top: 135 + (i % 2) * 45, width: 85 }} />)}
    {event && /구름|언덕/.test(event) && <img className="fp-twinkle" alt="" style={{ top: 103, left: 520, width: 186 }} src={art('forest-cloud')} />}
    {event && /비밀의 문/.test(event) && <img className="fp-twinkle" alt="" style={{ top: 126, left: 499, width: 210 }} src={art('place-gate-blank')} />}
    <Puppet actor={hero} left={hasFriend ? 229 : 438} size={hasFriend ? 260 : 310} />
    {page.friend && <Puppet actor={page.friend} left={747} size={215} flip />}
    {mystery && <img className="fp-twinkle" alt="" style={{ top: 290, left: 667, width: 355 }} src={art('forest-cloud')} />}
    {item && <div className="fp-treasure"><img src={item.src} alt={item.name} /></div>}
  </div>
}
