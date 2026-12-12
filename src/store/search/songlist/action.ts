// Modified by Sonar Hub for Android, 2026-12-12. Upstream attribution: NOTICE.
import { sortInsert, similar } from '@/utils/common'

import type { InitState, ListInfoItem, Source } from './state'
import state from './state'

export interface SearchResult {
  list: ListInfoItem[]
  limit: number
  total: number
  source: LX.OnlineSource
}


/**
 * 按搜索关键词重新排序列表
 * @param list 歌曲列表
 * @param keyword 搜索关键词
 * @returns 排序后的列表
 */
const handleSortList = (list: ListInfoItem[], keyword: string) => {
  const arr: Array<{ num: number, data: ListInfoItem }> = []
  for (const item of list) {
    sortInsert(arr, {
      num: similar(keyword, item.name),
      data: item,
    })
  }
  return arr.map(item => item.data).reverse()
}


const mergePage = (current: ListInfoItem[], incoming: ListInfoItem[], page: number) => {
  const items = page === 1 ? incoming : current.concat(incoming)
  return [...new Map(items.map(item => [item.source + ':' + item.id, item])).values()]
}

const setLists = (results: SearchResult[], page: number, text: string): ListInfoItem[] => {
  const totals: number[] = []
  let limit = 0
  let list: ListInfoItem[] = []
  for (const source of results) {
    list.push(...source.list)
    totals.push(source.total)
    state.maxPages[source.source] = source.limit > 0 ? Math.ceil(source.total / source.limit) : 0
    limit = Math.max(source.limit, limit)
  }

  state.maxPages.all = Math.max(0, ...results.map(result => state.maxPages[result.source] ?? 0))
  let listInfo = state.listInfos.all
  const total = Math.max(0, ...totals)
  if (page == 1 || (total && list.length)) listInfo.total = total
  else listInfo.total = limit * page
  listInfo.page = page
  list = handleSortList(list, text)
  listInfo.list = mergePage(listInfo.list, list, page)
  state.source = 'all'
  return listInfo.list
}

const setList = (datas: SearchResult, page: number, text: string): ListInfoItem[] => {
  // console.log(datas.source, datas.list)
  let listInfo = state.listInfos[datas.source]!
  listInfo.list = mergePage(listInfo.list, datas.list, page)
  if (page == 1 || (datas.total && datas.list.length)) listInfo.total = datas.total
  else listInfo.total = datas.limit * page
  listInfo.page = page
  listInfo.limit = datas.limit
  state.maxPages[datas.source] = datas.limit > 0 ? Math.ceil(datas.total / datas.limit) : 0
  state.source = datas.source
  return listInfo.list
}


export default {
  setSource(source: InitState['source']) {
    state.source = source
  },
  setSearchText(searchText: InitState['searchText']) {
    state.searchText = searchText
  },
  setListInfo(result: SearchResult | SearchResult[], page: number, text: string) {
    if (Array.isArray(result)) {
      return setLists(result, page, text)
    } else {
      return setList(result, page, text)
    }
  },
  clearListInfo(sourceId: Source) {
    let listInfo = state.listInfos[sourceId]!
    listInfo.page = 1
    listInfo.limit = 20
    listInfo.total = 0
    listInfo.list = []
    state.maxPages[sourceId] = 0
    listInfo.key = null
    listInfo.tagId = ''
    listInfo.sortId = ''
  },
}
