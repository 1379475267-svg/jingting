<p align="center">
  <img src="docs/header.svg" width="100%" alt="鲸听 Jingting · 水下声音实验室" />
</p>

<p align="center"><strong>座头鲸的一声长鸣，画出来是什么样？</strong><br />在 16 段真实水下录音里找鲸鸣、辨船声，也可以打开自己的录音。</p>

<p align="center">
  <a href="https://github.com/1379475267-svg/jingting/releases/latest/download/jingting.html"><strong>↓ 下载离线版 · 7.4 MB</strong></a>　 · 　<a href="GUIDE.md">使用指南</a>　 · 　<a href="来源.md">数据与署名</a>　 · 　<a href="https://github.com/1379475267-svg/jingting/releases">版本记录</a>
</p>

![鲸听实际运行界面，冰川湾座头鲸的觅食呼唤、声谱图和波形](预览/听座头鲸.png)

## 先听五秒

下载 `jingting.html`，用 Chrome 或 Edge 打开。首次试听请调低音量。录音和分析工具都在文件里，断网也能用。

1. 在「座头鲸的觅食呼唤」封面上点 **从 00:01 试听**。注意长音怎样慢慢抬高。
2. 在声谱图上横向拖选开头约 5 秒，点放大镜，再按 <kbd>L</kbd> 开启循环。横轴是时间，纵轴是频率。
3. 按 <kbd>M</kbd> 写下听记。下次点听记中的时间，就能回到同一段声音。

| 放大座头鲸的长音 | 把蓝鲸的低音移高两个八度 |
| --- | --- |
| ![座头鲸选段放大、循环及听记标记](预览/选段与听记.png) | ![蓝鲸的低频声谱，频率上限 125 Hz，四倍速试听](预览/蓝鲸低频.png) |
| 比较上下两条亮线，看看它们是否一起上扬。 | 选择 **125 Hz** 和 **4×**。音调随速度改变，图上的频率仍按原速标注。 |

## 试试盲听，再带走一张声谱图

<table>
<tr>
<td width="70%" valign="top">
<strong>盲听挑战</strong><br />
从八段录音中随机抽五题。听听能否分清虎鲸的咔嗒声、海面大雨和渡轮。答完可以回听错题。<br /><br />
<img alt="鲸听的五题盲听挑战实际界面" src="预览/盲听挑战.png" width="100%" />
<br /><br />
<strong>应用导出的 PNG</strong><br />
点相机保存当前视图，图中保留时间、频率、分析参数和录音出处。<br /><br />
<img alt="实际导出的座头鲸叫声声谱图" src="预览/导出示例.png" width="100%" />
</td>
<td width="30%" valign="top">
<strong>窄屏模式</strong><br />
打开声音档案，换一段录音。<br /><br />
<img alt="鲸听在 390 像素宽浏览器里的选段操作" src="预览/窄屏.png" width="100%" />
</td>
</tr>
</table>

### 分析自己的录音

- **导入**　拖入单声道或立体声音频。每份上限 32 MB，最长 5 分钟。音频留在本机。
- **剪辑**　拖选后导出原速 WAV，保留原声道数。试听时调过的速度和音量不写进文件。
- **听记**　导出 CSV 做整理，或用 JSON 备份听记和收藏。更换设备前请先备份，本地音频另行保存。

## 录音与读图

录音来自 [美国国家公园管理局冰川湾声库](https://www.nps.gov/glba/learn/nature/soundclips.htm) 与 [NOAA PMEL 声学项目](https://www.pmel.noaa.gov/acoustics/multimedia.html)。题图取自 NPS 座头鲸觅食呼唤的前 6 秒，按小段峰值绘制。可查阅[逐条录音清单](assets/library.json)、[素材署名](来源.md)和[第三方许可](vendor/LICENSES.txt)。

[WaveSurfer.js](https://github.com/katspaugh/wavesurfer.js) 绘制波形，[fft.js](https://github.com/indutny/fft.js) 计算频谱。图中颜色按当前视图自动调整，不能用不同截图的亮度比较声压。主峰也可能来自环境噪声。盲听使用已有标签，程序不会自动判定未知物种。

<details>
<summary><strong>从源码构建与运行测试</strong></summary>

已打包的 HTML 可以直接运行。修改 `src/` 后，在仓库根目录用 Python 3.10 或更高版本重建。构建只用标准库和仓库中的本地资源。

```powershell
python -I -B -X utf8 .\构建.py
```

以下为可选测试。需要 Node.js 和 Chrome，安装测试依赖时需要网络。

```powershell
npm install --no-save --no-package-lock playwright-core@1.62.1
node .\tests\offline.cjs
node .\tests\touch.cjs
```

测试时浏览器处于离线模式。覆盖内置录音播放、声谱与选段导出、盲听、听记备份和模拟触屏操作。要改用 Edge，先在 PowerShell 执行 `$env:CHANNEL="msedge"`。

</details>

---

<p align="center"><a href="https://github.com/1379475267-svg/zhulang">去「逐浪」看看海豹和企鹅去了哪里　→</a></p>
