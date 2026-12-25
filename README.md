# 钻石狂潮 — Diamond Rush (40 关经典复刻桌面版)

致敬 2006 年 Gameloft 诺基亚塞班经典动作解谜冒险游戏《钻石狂潮》，使用 TypeScript + HTML5 Canvas（高清复古像素图集）+ Web Audio 16-bit 合成音效 + Electron 打造，完整复刻三大世界共 **40 关** 与 **3 场章节 Boss 战**。

## 游戏特色

- **完整 40 关内容**：
  - **世界 1 · 吴哥窟（Angkor Wat）**：9 主线关 + 4 隐藏关，Boss「远古巨蟒」→ 夺得**火之钻石**
  - **世界 2 · 巴伐利亚城堡（Bavaria）**：10 主线关 + 3 隐藏关，Boss「邪恶条顿骑士」→ 夺得**银之钻石**
  - **世界 3 · 西藏冰窟（Tibet）**：11 主线关 + 3 隐藏关，Boss「雪山雪人王」→ 夺得**冰之钻石**
- **忠实还原核心解谜机制**：藤蔓/蛛网/薄雪承重与割除、重力落石与侧滑滚落、落石砸怪、推石填水/填岩浆搭桥、压力开关与多色铁门、碎裂地砖、暗箭/喷火/地刺/冰锥机关、蓝水晶存档点与经典防卡死回档（`R`）、隐藏暗墙与跨世界隐藏关传送门。
- **三大神秘道具**：
  - 🧭 **指南针（Compass）**：探测隐藏暗墙、红钻、隐藏传送门与出口方位
  - 🔨 **神秘铁锤（Mystic Hammer）**：砸碎裂纹砖墙、击碎冰块、击晕近身敌人与破防 Boss
  - 🪝 **神秘抓钩（Mystic Hook）**：隔空跨越水潭/岩浆拉动巨石、木箱、冰块、触发远程拉杆或直接钩取钻石
- **自由怀旧模式**：世界地图营地支持用紫钻升级最大生命上限，亦可一键开启「解锁全部 40 关与三道具」自由重温任意章节与 Boss 战。

## 操作说明

| 按键 | 功能 |
| --- | --- |
| `↑ ↓ ← →` 或 `W A S D` | 移动、割藤蔓、推巨石/冰块/木箱 |
| `Space` / `Z` / `F` | 使用当前选中的神秘道具 |
| `1` / `2` / `3` 或 `Q` / `Tab` | 快捷切换 指南针 / 铁锤 / 抓钩 |
| `X` | 快速发射神秘抓钩 |
| `R` | 防卡死回溯至最近蓝水晶存档点 |
| `Shift + R` | 重置当前关卡 |
| `Esc` | 暂停 / 返回菜单 |

## 开发与打包命令

```bash
npm install          # 安装依赖
npm run dev          # 启动本地 Web 开发预览 (http://localhost:5173)
npm test             # 运行核心引擎、Boss 与全 40 关校验测试
npm run typecheck    # TypeScript 类型检查
npm run start:electron # 以 Electron 桌面窗口运行
npm run dist:mac     # 构建 macOS (.dmg) 安装包
npm run dist:win     # 构建 Windows (.exe NSIS + .zip) 安装包
npm run dist:all     # 一次性构建 macOS + Windows 双端安装包
```

## 贡献者（Contributors）

- **[@fataoup](https://github.com/fataoup)** — 项目发起人、产品策划、测试验收与发布维护
- **Antigravity (Google DeepMind AI Assistant)** — 架构设计、引擎与 40 关实现、像素图集与合成音频、双端打包协作开发

