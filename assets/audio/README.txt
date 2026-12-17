自定义猫叫 / 配音替换说明
========================

1. 将你录制的 .mp3 或 .wav 音频文件放入当前目录 (assets/audio/)，例如：
   - aowu_1.mp3  (轻按小嗷呜)
   - aowu_2.mp3  (中蓄力嗷呜)
   - aowu_3.mp3  (满蓄力超级嗷呜)
   - nage.mp3    (呐个防御声)
   - parry.mp3   (完美弹反音效)
   - hit.mp3     (挨打猫叫)
   - ko.mp3      (KO 音效)

2. 打开 js/audio.js，找到顶部的 CUSTOM_AUDIO_CONFIG，将对应的 null 改成路径即可，例如：
   aowu_1: './assets/audio/aowu_1.mp3',
   nage: './assets/audio/nage.mp3',

留空 (null) 的项会自动使用内置的电子合成猫叫，互不影响。
