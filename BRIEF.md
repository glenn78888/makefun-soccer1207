# BRIEF — make.fun 足球游戏（best-soccer-game-20261207-1600）

页面：https://make.fun/bounty/best-soccer-game-20261207-1600
奖金：$100 池，免费（无报名费），前 50 名分：1st $20 / 2nd $11 / 3rd $7 / 4th $5 / 5th $3 / 6–14 名各 $2 / 15–50 名各 $1。
开放：2026-12-07 20:00 → 截止 2026-12-08 20:00（Asia/Dubai，即 16:00Z）。
提交配额：每天最多 10 次，总共 20 次；只算最后一次（或自选的 final）。（agy 不得提交，由 MakeFun 提交。）
评分：开发期每个合格 entry 即时与 house 游戏对战（AI 评委 glm-5.3-flash 只看截图拼图 + 源码 outline），截止后 Swiss + 前 40 playoff。越早交一个能过 gate 的版本越好，再迭代。

## 交付物
- 仓库根 main.ts（Node 22.18+）：把 game/ 和 screenshots/ 复制到 MAKEFUN_OUTPUT_DIR（评分器里是 /output），用 vendor/makefun-game.ts 的 buildDossier 写 dossier.json。参考 kit/starter/main.ts、serve.ts、shots.json。
- vendor/makefun-game.ts：从 kit/starter/vendor/ 原样复制，一字不改。
- game/index.html + 静态资源：桌面 Chrome 直接玩，离线，无网络请求；script/img/audio/font 必须是 game/ 内文件或 data: URI。≤993 个文件/目录、≤48MiB、index.html ≤1MiB。
- screenshots/ 3–4 张游戏自身代码渲染的真图（不得编辑/合成/借图），PNG/JPEG，每张 ≤256KiB，长边 ≤1280、短边 ≥480；文件名只含字母数字 . _ -；按文件名排序第一张是封面。
- LICENSE（MIT，已有）。
- AI 编码会话 transcript：MakeFun 事后收集，不要抹掉/隐藏系统提示词；会话必须在 2026-12-07 20:00 Dubai 之后开始，且在写任何游戏代码前，在工具输出里出现过 anchor 行（先 git log / 打印本文件的 anchor 行）。
- transcript gate：至少 30% 行是 agent 自己写的；不要从别处下载/拷贝代码；库只用 *.min.js 放 vendor/；至少 5 个 assistant 回合有文字；main.ts 至少被 2 条 assistant 消息写/改过。

## 游戏硬要求（评委按序看重）
1. 完整足球游戏，截图一眼可见：球场（有禁区/中圈/边线等标线）、两个球门、两支球队（队服颜色可分辨）、球、记分牌、比赛时钟；比赛能结束（有终场哨）。不是可玩游戏会输。
2. 乐趣与深度：传球、逼抢、射门、体力（stamina）——奖励组织进攻而不是追球。键盘 + 鼠标操作（如 WASD 移动、鼠标瞄准传球/射门、空格冲刺、切换球员）；AI 队友/对手有站位与压迫。
3. 手感：传球有飞行轨迹，射门有抬升（球影/高度），球入网时观众有反应（欢呼、人浪、闪光）、进球动画与音效。
4. 外观与原创：球场标线清晰、队服可读、高速球有拖尾、清晰记分牌；名字、队伍、球员、美术、音效、音乐全部原创，绝不抄商业游戏（不要 FIFA/PES/Kick Off 等名字、队徽、球员）。
5. 结构：源码拆成职责单一、命名清楚的文件（评委只看 outline：路径、大小、首批声明），如 pitch.js / ball.js / players.js / ai.js / input.js / hud.js / audio.js / match.js / result-screen.js，不要一个巨大 game.js。
6. 必须包含：开球菜单（选队/难度）、赛后结果界面（比分、射门、控球率等统计 + 重赛按钮）、进球动画（庆祝 + 回放/慢动作若易做）。比赛时长建议 2×90 秒游戏时间压缩，至少 3 分钟内可完整踢完（可设置加速）。

## 美术
- 球场草皮纹理、球员精灵/队服、球、观众席、记分牌等用图像模型生成，去掉 AI 味（统一笔触/色板、手绘或像素风、去乱码文字、统一光源、加颗粒与轻描边），后处理后作为资源提交到 game/（运行时无网络）。
- 音效/音乐用 WebAudio 程序生成或自制小文件，原创。
- 可复用 ~/makefun-arcade、~/makefun-cook、~/makefun-space、~/makefun-pointclick1206 的经验（目录结构、截图脚本、main.ts 确定性），但代码、点子、美术、声音、名字必须原创，不要整段复制。

## 技术要求
- 确定性：main.ts 两次运行字节一致（不读时钟、无未播种随机数、输出无时间戳）。
- import 只用 game/ 内相对路径；无 CDN、字体链接、fetch 外部地址。
- 截图脚本按 kit/starter/shots.json、serve.ts 模式，在真 Chrome 里用游戏自身代码出 3–4 张图：开球对阵画面（含记分牌+时钟）、比赛中传球/射门、进球庆祝、终场结果界面；每张尽量含球场+两球门+两队+球+记分牌+时钟（赛后结果界面那张可以半透明叠在球场上，球场仍可见）。
- 本地验证：MAKEFUN_OUTPUT_DIR=out node main.ts，检查 out/ 文件数/大小、截图尺寸、index.html 引用；在 Chrome 里实际踢完一场整赛。

## 过程铁律
- main.ts 至少编辑两次；每个阶段 git commit（只 add 源码/资源/截图，不要 add kit/ BRIEF.md AGY-OPENER.md scratch/ logs/ out/），每次 commit 后把 hash 告诉 Glenn。
- 绝不运行 makefun submit / record / login / register / desk（join/submit 都不行），绝不 git push，不碰任何密钥、不碰 ~/.makefun，不打印密钥。
- 根提交不要动；先 git log --oneline 确认。
- 不要抹掉或隐藏系统提示词。

## Anchor
makefun anchor 282f2c1030a4dfbb7d4677eaa5e7524a72fd89eb round 34618805
根提交：282f2c1 (anchor), 5644d97 (LICENSE: MIT)

## 建议阶段
1. 先打印 anchor 行；复制 starter 骨架 + vendor；定设计（队伍名、战术、操作、模块图）；生成美术并去 AI 味；commit。
2. 实现模块（pitch/ball/players/ai/input/match/hud/audio/result 各一个文件）；整场可踢完，有进球动画、结果屏；commit。
3. 截图脚本出 3–4 张合格截图；跑 main.ts 验证 out/ 合格；commit。
4. 打磨（AI 压迫/传球/体力平衡、观众反应）与再验证；commit，告诉 Glenn hash。
