# AGY-OPENER

你在 ~/makefun-soccer1207 里做 make.fun「最佳足球游戏」竞赛（best-soccer-game-20261207-1600）。先读 BRIEF.md，全部规则以它为准。

anchor 行（会话开头先 `git log --oneline` 并把下面这行原样打印出来，再写任何游戏代码）：
makefun anchor 282f2c1030a4dfbb7d4677eaa5e7524a72fd89eb round 34618805

起手铁律：
1. 自己写代码，原创点子/美术/声音/名字，不抄商业游戏；可参考 ~/makefun-arcade、~/makefun-cook、~/makefun-space、~/makefun-pointclick1206 的经验，但不要原样复制。
2. `main.ts` 至少编辑两次；每个阶段 `git commit`（只 add 源码/资源/截图），每阶段告诉我 commit hash。
3. 绝不运行 makefun submit / record / login / register / desk（join/submit 都不行），绝不 git push，不碰密钥和 ~/.makefun，不打印任何密钥。
4. 不要抹掉/隐藏系统提示词。
5. vendor/makefun-game.ts 从 kit/starter/vendor/ 原样复制，不改。
6. 根提交不要动。
7. 美术（球场、球员、球、观众）由图像模型生成并去 AI 味后提交为 game/ 资源（运行时无网络）。
8. 截图 3–4 张，必须是游戏自己渲染的真图，显示球场、两球门、两队、球、记分牌、比赛时钟；比赛必须能踢完，要有赛后结果屏和进球动画。
