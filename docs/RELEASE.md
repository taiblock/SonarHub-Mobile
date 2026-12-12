# Android 开发与发布检查

使用干净的工作目录。**不应将原始混合工作区直接推到 GitHub**。独立源码候选不含 Git 历史、自动发布工作流、桌面端、个人配置、签名材料或依赖缓存。候选可用于复核，并不表示可跳过最终许可和设备验收。

## 1. 核验源码

本次归档在根目录提供 `SOURCE-FILES.sha256` 和 `tools/verify-source.cjs`。用 Node.js 22.14+ 或 24，在安装依赖前执行：

```sh
node tools/verify-source.cjs
```

逐项校验文件名、大小写、SHA-256、附加文件和不应随包出现的内容。哈希用于核对交付文件未意外改变，并不是发布者签名。请另从可信渠道核对 ZIP 散列。修改源码后原清单自然会不匹配，不要为通过检查而跳过异常。

应用的更新入口只在用户主动点按时打开 [Android Releases](https://github.com/taiblock/SonarHub-Mobile/releases)。不使用上游软件的版本 API，不请求系统安装 APK 权限。官方发行的 Android 包名为 `dev.sonar.hub.mobile`，测试版与正式版相互独立。

## 2. 本地开发

建议先审查依赖和构建脚本。需要 Git、npm、JDK 17、Android SDK Platform 36、Build Tools 35.0.0 和 NDK 26.1.10909125。仓库附有 Gradle Wrapper 8.8；本次独立离线构建使用兼容的 Gradle 8.9。首次安装依赖需要网络和对锁定依赖仓库的访问。工程保留上游开发基线；本次离线 Node 验证使用 24.x。不要将本机 SDK 路径提交到仓库。

```sh
npm ci
node android/sonar-eq/patch.cjs --ensure
node android/sonar-eq/patch.cjs --check
npx --no-install tsc --noEmit
node --test "tests/sonar-*.cjs"
```

音效补丁只接受锁定版本及已知补丁状态。未知版本报错时先检查锁文件与依赖差异，不要绕过校验。其他设备限制见 [音效说明](../android/sonar-eq/README.md)。

### 在独立候选中构建

Windows PowerShell：

```powershell
cd android
.\gradlew.bat :app:assembleDebug
# 或生成发布构建
.\gradlew.bat :app:assembleRelease
```

Linux/macOS 可在相同目录使用 `sh gradlew :app:assembleDebug`。Debug 只适合开发，使用 Android 工具的本地调试签名，运行时可能需单独启动 Metro。候选默认 **不签署 Release**，输出位于 `android/app/build/outputs/apk/`。未签名 APK 不能直接安装。这里没有实际私钥、证书或签名配置文件，也不获取原工程签名。

如确需签发，按 [Android 应用签名说明](https://developer.android.com/studio/publish/app-signing) 自行在可信构建环境维护密钥。候选支持通过私有构建环境注入 Gradle 属性 `MYAPP_UPLOAD_STORE_FILE`（建议绝对路径）、`MYAPP_UPLOAD_STORE_PASSWORD`、`MYAPP_UPLOAD_KEY_ALIAS` 和 `MYAPP_UPLOAD_KEY_PASSWORD`；四项缺一则拒绝部分配置。不要在仓库或命令历史中写入凭据。签名不同的 APK 无法直接覆盖原应用；请先备份用户数据，不要为试装卸载在用版本。

## 3. 手工验收清单

- [ ] 空白测试环境安装：只显示音枢图标与名称；许可声明保留；不弹上游更新，不预选音源，不提供脚本。
- [ ] 使用自制测试音频，检查本地播放、切歌、旋转屏幕、锁屏返回、队列和收听历史。无权限、无网与缺失文件不会白屏。
- [ ] 切换浅色和深色，验证大字体、窄屏、长歌名。分别检查点封面、拖动歌词、滑到评论及返回。检查减少动态效果配置。
- [ ] 若设备支持，比较原声、预设、自定义、硬件卸载后重启；验证状态提示和实际听感，不把支持状态当作听觉效果。
- [ ] 最终截图只在独立测试配置中使用原创标题、原创图案或空状态；不露通知、状态栏个人信息、真实账号、历史与第三方内容。当前 README 只有布局示意。
- [ ] 在干净构建机重装依赖并校验产物、包名、签名与升级路径。确认平台目标 SDK、权限和实际分发渠道要求。
- [ ] 复核[第三方条款](THIRD-PARTY.md)，确定有效的维护者联系渠道，再决定是否公开。此候选未创建远程仓库、未推送代码。

## 对应源码与署名

发布前核验 [许可表](THIRD-PARTY.md) 和 [库源码说明](METADATA.md)，不要只上传 APK。请在每次改变依赖后重做运行时许可和源码核对。
