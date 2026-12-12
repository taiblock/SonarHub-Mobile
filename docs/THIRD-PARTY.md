# 第三方组件与待确认项

以下记录覆盖该版本的源码来源、构建依赖和需随附的许可材料，不是平台内容授权或法律审查意见。

| 内容 | 来源与处理 |
| --- | --- |
| Android 基线 | [LX Music Mobile 1.9.4](https://github.com/lyswhut/lx-music-mobile/tree/c7ea485b7c4009fb708c043b4003269ddbe1b54f)；保留原 [Apache 2.0](../LICENSE)、上游[补充协议](UPSTREAM-TERMS.md)、署名及变更说明。基线根目录无单独 NOTICE；[本分支 NOTICE](../NOTICE) 为新增说明。 |
| 简繁转换 | `src/utils/simplify-chinese-main`：Shigma，随附 [MIT 许可](../src/utils/simplify-chinese-main/LICENSE.md)。 |
| MaterialCommunityIcons | 打包字体与锁定的 react-native-vector-icons 10.2.0 中同名字体 SHA-256 一致。封装代码的 [MIT 许可](licenses/react-native-vector-icons.txt) 与[字体及图标的许可说明](https://github.com/Templarian/MaterialDesign/blob/master/LICENSE) 分开核对。不要把封装库的许可直接等同于所有字形许可。 |
| 字体和头像替换 | 已移除旧字体及字形配置和旧头像图片，原有 52 个图标名映射至同一份 MaterialCommunityIcons 字体，缺省头像用 `account-circle`。Pictogrammers 对字体给出 [Apache 2.0 许可说明](https://github.com/Templarian/MaterialDesign/blob/master/LICENSE)。 |
| Android 构建 | [Gradle 8.8](https://gradle.org/release-checksums/) 的 Wrapper JAR 已按官方 SHA-256 对照。独立候选为 Gradle 分发文件增加官方哈希校验；未附带 Gradle 安装包或构建缓存。 |
| 音效与运行时 | [音效补丁](../android/sonar-eq/README.md) 对锁定的 TrackPlayer 版本校验后应用。React Native、Android SDK、播放器、QuickJS 封装及其传递依赖依各自条款。构建前请审查包锁、Gradle 配置和脚本。 |
| 网络适配器 | `src/utils/musicSdk` 保留上游平台元数据请求、参数常量和兼容逻辑。已移除 KG 旧分享兼容分支中的不透明压缩脚本。这些适配器与用户另行导入的音源脚本不同。代码可见不等于接口或平台内容已有再分发授权。 |

## 随 APK 附带的声明

`assets/notices/` 包括本项目的 Apache-2.0 文本、NOTICE、上游补充协议、简繁转换与图标封装的许可，以及依据锁定版本汇集的直接运行依赖许可。滑块组件的 MIT 文本来自[对应版本](https://github.com/callstack/react-native-slider/blob/v4.5.7/LICENSE.md)。这些说明不是传递依赖或平台内容的完整授权证明。

[运行时依赖索引](../android/app/src/main/assets/notices/runtime-components.txt)和[许可原文](../android/app/src/main/assets/notices/runtime-licenses.txt)依据 ARM64 的 Metro 映射、Gradle 运行时图及原生依赖版本整理；索引包括传递依赖及 6 个只解析元数据的坐标，并非每一项都以独立文件进入 APK。Android 框架和操作系统不包含在内。另见[本地媒体库对应源码及修改办法](METADATA.md)。

## 本次处理

新图标由音枢自有声波图形生成，替换旧应用图标，未引入外部封面。源码仅有一个音频资源：`sonar-silence.wav`，为程序生成的 2 秒全零单声道 PCM，占位而非歌曲。移除了无须随浅深主题打包的旧壁纸引用。自定义脚本预加载桥是上游程序运行接口，不是音源脚本。

## 公开前仍需做

1. 核验平台适配器与必要依赖的来源、授权、接口条件及非加密连接。对无法确认的权利先获取许可、替换或移除，不要直接发布。
2. 每次改依赖后用新构建的映射和运行时图重新核对索引；发行时一并提供对应版本的应用源码、库源码及通知，核对签名、哈希和附件。
3. 确定对外反馈渠道，审查权限、网络流向、隐私披露与实际发布地区的要求。项目运营政策和免责声明不保证零风险。
