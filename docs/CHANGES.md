# 改动索引与兼容性

基线：[lyswhut/lx-music-mobile · c7ea485](https://github.com/lyswhut/lx-music-mobile/tree/c7ea485b7c4009fb708c043b4003269ddbe1b54f)（v1.9.4）。此处是音枢 Android 修改说明，不代表上游发布记录。独立源码候选中另附 `docs/FILE-CHANGES.md` 逐文件索引。

| 位置 | 音枢修改与注意点 |
| --- | --- |
| `android/app/src/main/res`、`src/components/common/SonarMark.tsx` | 新声波标志；五档普通与圆形图标、Android 8+ 自适应图标、Android 13+ 主题图标。不同启动器的裁切和主题色由系统决定。 |
| `src/screens/Home`、`src/components/common/headerControl.ts` | 竖屏导航、搜索、推荐横滑、榜单显示范围、播放历史、统一控件密度及浅深色主题。搜索控件采用无填充细描边；“我的列表”左侧依次放置新建和导入。 |
| `src/core/discoveryMusic.ts`、`discoveryFeed.ts` | 本地重排，结合日期和近期收听因素。候选集合由可获取的榜单决定，并非全库个性化服务。 |
| `src/core/discoveryPlayback.ts`、`sourcePages.ts`、`albumQueue.ts` | 按来源接续队列，检查页码、来源、总数和专辑 ID，阻止过时请求覆盖新选择。不按名字猜整张专辑。 |
| `src/components/player`、`src/screens/PlayDetail`、`src/screens/Comment` | 迷你与全屏播放控制、歌词定位、封面与评论切换、动效与本机背景图。 |
| `android/sonar-eq`、`src/screens/Home/Views/Setting/settings/Player` | 音效与设备播放会话相连，自定义曲线和预设共享同一处理器。详见[实现及局限](../android/sonar-eq/README.md)。 |
| `src/screens/Home/Views/Setting/settings/Basic/UserApiEditModal` | 只允许手动选择本地文件或提供 HTTPS 直链，导入前须确认。新安装为空，移除仓库发现、订阅和批量下载。脚本不自动启用，下载不跟随重定向、不改投代理。 |
| `src/core/init`、`src/navigation`、设置与应用清单 | 区分本分支和上游。移除错误的上游更新检查、下载弹窗与安装 APK 权限；竖屏与横屏均由用户主动打开 taiblock/SonarHub-Mobile 的 Android 发布页。脚本不能提供应用更新链接。 |
| `src/components/common/Icon.tsx`、评论头像、KG 歌单兼容 | 52 个旧图标名称改走统一的 MaterialCommunityIcons 字体，头像缺失使用本地图形。移除不透明压缩模块；旧分享链接优先走现有歌单 ID 查询，无可用 ID 时尝试原分享信息。 |
| `tests`、`tools` | 页面交互、分页、异步取消、音效、启动、品牌和打包边界的离线检查。 |

## 特意保留的内容

- 许可证、作者署名、上游链接、适用的补充协议和来源注释不能当作品牌水印删除。
- 对外应用标识为 `dev.sonar.hub.mobile`；Java 命名空间 `cn.toside.music.mobile`、类型名 `LX.*`、内部事件与部分存储键是技术接口，不是商店名称。直接全文替换会破坏老数据、跨模块调用和兼容性。
- `lxmusic://`、`.lxmc`、脚本运行桥和备份格式属于兼容协议。它们不表示已配置或提供任何第三方播放源。
- 编译依赖仍指向上游公开仓库和锁定提交，不表示本应用由上游发布。桌面版、旧 Android 工程、个人文件、真实音乐和第三方音源脚本不随本候选交付。
