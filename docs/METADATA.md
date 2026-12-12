# 安卓本地音乐标签与随附源码

## 构建边界

音枢保留上游 MIT 的 `react-native-local-media-metadata` 桥。该桥内的 Jaudiotagger Android 2.2.6 分支按 **LGPL 2.1 或更高版本** 处理，不是 MIT 或 Apache-2.0 的一部分。依赖固定在 [上游提交](https://github.com/lyswhut/react-native-local-media-metadata/tree/1b5be310d112afce0df598d3e9c7521c3311049c)。构建不复制、不编译其旧桌面树组件和旧字符集兼容文件。Gradle 中的 `prepareSonarMetadata` 只处理本地媒体模块，字符集使用 Android 平台 API；用于 MP4 的新索引是独立实现，按本项目 Apache-2.0 许可提供。原库的其他版权与许可声明保留。

每次分发二进制时请一同提供该版本的应用源码、构建脚本和 `SonarHub-Mobile-Corresponding-Source.zip`。附包包含已适配的库源码和许可、juniversalchardet 2.5.0 的 Maven 源码（按多许可中的 MPL 1.1 提供），以及 OkHttp 4.9.2 使用的 Public Suffix List 数据及其 MPL 2.0 许可。应用不禁止为个人使用而修改库，也不禁止用于调试这些修改的逆向工程。请使用自己的签名和测试设备，勿卸载有数据的旧版本以试验重链。

## 修改后重新构建

1. 在新目录解开与二进制同一版本的源码，先执行 `node tools/verify-source.cjs`。按 [构建文档](RELEASE.md) 设置 JDK、Android SDK 和 Node，准备锁定的依赖。
2. 为替换库，将随附源码中的 `local-metadata/android/src/main/java` 放入单独的可写副本，修改所需 Java 文件。将模块的 Java 输入指向这个副本：在顶层 `android/build.gradle` 的 `prepareSonarMetadata` 配置中，把 `from(metadataLibrary.file('src/main/java'))` 的路径改为副本的绝对路径。无需获取任何签名密码。独立索引仍由应用目录下 `android/sonar-metadata/java` 提供。
3. 运行 `node android/sonar-eq/patch.cjs --ensure`，然后进入 `android`，运行 `./gradlew :app:assembleRelease`（Windows 用 `gradlew.bat`）。支持自行修改、重新编译、重链和独立签名，不必联系发布者。不要使用发布者应用 ID 覆盖其他证书签署的安装包。

## 仅用合成文件检查

测试源码见 `android/sonar-metadata/tests/MetadataRoundTrip.java`。使用 JDK 17，把适配后的 `org/jaudiotagger`、独立索引和测试文件编译到临时目录（UTF-8）。输入使用标题为 `SonarFixture` 的自制静音样本：M4A、MP4 分别测试前置和后置元数据，另加 MP3、FLAC 和名以 `bad-` 开头的损坏样本。用 `java -Dsonar.test.cover=图片绝对路径 -cp 编译目录 MetadataRoundTrip 各测试路径` 运行。测试只新建同目录的 `edited-` 副本；已有同名文件时拒绝覆盖。封面可使用源码中的 `src/resources/images/sonar.png`。以 FFmpeg 对写入前后分别执行 `ffmpeg -v error -i 输入 -map 0:a:0 -c:a copy -f hash -hash sha256 -`，哈希应相同。

本检查不代表所有媒体编码、加密媒体、存储提供商、设备权限或断电恢复均已验证。修改标签前请保留原文件。
