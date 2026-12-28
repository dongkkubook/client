import { addClouds, linkClouds } from './clouds'
import { addFriendDrawing } from './drawFriend'
import { addDrawing } from '../../drawing'
import { linkTalks, talkFrom } from './drawTalk'
import { lockEasels } from './easelLock'
import { addEaselPicks } from './easelPick'
import { SCREEN } from '../../../figma/ids'
import flowFile from '../../../figma/flow.json'
import flowPatch from '../../../figma/flow.patch.json'
import { addFriendPicks } from './friendPicks'
import { addLeaveAsks } from './leaveAsk'
import { addLive } from './live'
import { mergeFlow, mergeScreens } from '../../../figma/merge'
import { addRests } from './rest'
import screensFile from '../../../figma/screens.json'
import screensPatch from '../../../figma/screens.patch.json'
import { addStoryBook } from './storyBook'
import { addFriendSwap } from './swapFriend'
import { addTalks } from './talk'
import type { FlowFile, FlowPatch, ScreensFile, ScreensPatch } from '../../../screen-player/types'

/** 화면별 층과 화면 사이의 연결. 층이 없거나 자료에 없는 화면은 아직 넣지 않은 화면이다 */
export const kidData = {
  screens: mergeScreens(screensFile as ScreensFile, screensPatch as ScreensPatch).screens,
  flow: mergeFlow(flowFile as unknown as FlowFile, flowPatch as unknown as FlowPatch),
}
// 빈 책장에서 온 홈(SCR-01A)에서는 홈의 탁자만 누를 수 있다
kidData.flow.screens[SCREEN.homeInvite].hots = kidData.flow.screens[SCREEN.home].hots.filter((hot) => hot.n.includes('탁자'))
addEaselPicks(kidData.screens, kidData.flow)
lockEasels(kidData.screens, kidData.flow)
addClouds(kidData.screens, kidData.flow)
addLive(kidData.screens, kidData.flow)
addLeaveAsks(kidData.screens, kidData.flow)
addFriendPicks(kidData.screens, kidData.flow)
addFriendSwap(kidData.screens, kidData.flow)
addDrawing(kidData.screens, kidData.flow, talkFrom)
addFriendDrawing(kidData.screens, kidData.flow)
addTalks(kidData.screens, kidData.flow)
linkTalks(kidData.flow)
addRests(kidData.screens, kidData.flow)
addStoryBook(kidData.screens, kidData.flow)
linkClouds(kidData.flow)
