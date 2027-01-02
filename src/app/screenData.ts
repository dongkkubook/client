import { addClouds, addEaselPicks, addForest, addPlay, addHeardSigns, addLeaveAsks, addLive, addPhotos, addRests, addTalks, ASKS, linkClouds, linkForest, linkPlay, linkTalks, talkFrom } from '../features/story'
import { addFriendDrawing, addFriendPicks, addFriendSwap, addHeroDrawing, addHeroFriend, addHeroName, NOT_YET, onPaper } from '../features/friends'
import { addPlaces } from '../features/places'
import { addDrawing } from '../features/drawing'
import { SCREEN } from '../figma/ids'
import flowFile from '../figma/flow.json'
import flowPatch from '../figma/flow.patch.json'
import { mergeFlow, mergeScreens } from '../figma/merge'
import screensFile from '../figma/screens.json'
import screensPatch from '../figma/screens.patch.json'
import { addStoryBook } from '../features/shelf'
import type { FlowFile, FlowPatch, ScreensFile, ScreensPatch } from '../screen-player/types'

/** 화면별 층과 화면 사이의 연결. 층이 없거나 자료에 없는 화면은 아직 넣지 않은 화면이다 */
export const screenData = {
  screens: mergeScreens(screensFile as ScreensFile, screensPatch as ScreensPatch).screens,
  flow: mergeFlow(flowFile as unknown as FlowFile, flowPatch as unknown as FlowPatch),
}
for (const def of Object.values(screenData.screens)) def.layers = def.layers.map(onPaper)
// 빈 책장에서 온 홈(SCR-01A)에서는 홈의 이젤과 탁자만 누를 수 있다
screenData.flow.screens[SCREEN.homeInvite].hots = screenData.flow.screens[SCREEN.home].hots.filter((hot) => /이젤|탁자/.test(hot.n))
addHeroFriend(screenData.screens, screenData.flow)
addEaselPicks(screenData.screens, screenData.flow)
addClouds(screenData.screens, screenData.flow)
addLive(screenData.screens, screenData.flow)
addPlaces(screenData.screens, screenData.flow, NOT_YET)
addForest(screenData.screens, screenData.flow)
addPlay(screenData.screens, screenData.flow)
addLeaveAsks(screenData.screens, screenData.flow)
addFriendPicks(screenData.screens, screenData.flow)
addFriendSwap(screenData.screens, screenData.flow)
addDrawing(screenData.screens, screenData.flow, talkFrom)
addFriendDrawing(screenData.screens, screenData.flow)
addHeroDrawing(screenData.screens, screenData.flow)
addTalks(screenData.screens, screenData.flow)
linkTalks(screenData.flow)
linkForest(screenData.flow)
linkPlay(screenData.flow)
addRests(screenData.screens, screenData.flow)
addStoryBook(screenData.screens, screenData.flow)
linkClouds(screenData.flow)
addHeardSigns(screenData.screens, screenData.flow, ASKS)
addPhotos(screenData.screens, screenData.flow, ASKS)
addHeroName(screenData.screens, screenData.flow)
