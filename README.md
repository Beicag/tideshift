# 潮汐行动 · TIDESHIFT

[在线试玩](https://beicag.github.io/tideshift/) · [直接体验赛后复盘](https://beicag.github.io/tideshift/replay.html) · [下载离线版](https://github.com/Beicag/tideshift/raw/refs/heads/main/docs/index.html)

一款在浏览器中运行的 3v3 单机竞技游戏。你和两名电脑队友组成蓝队，在湾区码头与橙队展开三分钟的比赛。每标记一名对手得一分，终场总分高的队伍获胜。

![湾区码头大厅](screenshots/lobby.png)

## 开始游戏

使用支持 WebGL 2 的电脑浏览器，连接键盘和鼠标。选好标准或进阶难度，点击「开始对战」，允许浏览器锁定鼠标。手机可以查看赛场和体验复盘。

| 操作 | 按键 |
| --- | --- |
| 开局 | Enter |
| 移动和转向 | W、A、S、D 和鼠标 |
| 发出标记光束 | 鼠标左键，可按住 |
| 冲刺、跳跃 | Shift、空格 |
| 查看双方积分 | 按住 Tab |
| 暂停 | Esc 或 P |
| 全屏、静音 | F、M |

![游戏对局](screenshots/match.png)

## 比分回看

赛后可以在曲线上移动鼠标或拖动，查看双方在该时刻的比分。按左右方向键逐秒回看，配合 Shift 一次跳十秒。「回看关键分」定位到最后一次打破平局的时刻。平局时定位到最后追平的一分。

[示例复盘](https://beicag.github.io/tideshift/replay.html)来自固定输入的模拟对局，演示了第 2 分 55 秒的关键分。它只回放计分过程，不会写入个人战绩。

![赛后分差与队员得分](screenshots/result.png)

## 离线运行

下载 [docs/index.html](docs/index.html) 后用浏览器打开即可。游戏所需的代码、插图、字体和音效都包含在这个文件中。设置、最佳得分与最近五局成绩保存在浏览器本地。清除浏览器数据会移除这些记录。

## 本地开发

使用 Node.js 24 和 npm。安装依赖后执行以下命令，打开 [本地大厅](http://127.0.0.1:4783/)。

```sh
npm ci
npm run build
npm start
```

- `src/match.js`、`src/map.js` 负责比赛、电脑选手和赛场布局。
- `src/harbor.js`、`src/runners.js` 和 `src/audio.js` 负责 3D 场景、选手动作和合成音效。
- `src/game.js`、`src/shell.html`、`src/ui.css` 负责交互和界面，`src/review.js` 负责积分板与赛后回看。
- `npm test` 运行单元测试。`npm run check` 还会重新构建并用本机 Chrome 检查音效、交互、异常恢复和结算。完整的 Chrome 对局测试可运行 `npm run test:matrix -- chrome1366`。
- `npm run pages` 需要已安装 Chrome 的环境。它从源文件构建游戏，运行固定输入的比赛，校验计分后更新截图和 `docs/` 下的静态站点。GitHub Pages 的发布源为 `main` 分支的 `/docs` 目录。

## 开源许可

项目使用 [MIT 许可证](LICENSE)。大厅插图由 ImageGen 生成。港口、选手、标题和音效为本项目制作。Three.js、Lucide 和 Barlow Condensed 保留各自许可，详见[第三方声明](docs/THIRD_PARTY_NOTICES.txt)。
