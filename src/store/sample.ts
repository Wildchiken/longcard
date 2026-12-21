export const SAMPLE_ZH = `楼下那家面馆

开了十一年，换过两次招牌，没换过汤。

老板每天五点起来熬骨头，说汤要“滚到发白，再小火守着”。我问守多久，他说**看天气**。

冬天的第一碗面总是最好吃的。窗上起雾，隔壁桌的人在聊房租，收音机里放着听不清的老歌。那一刻我觉得，==日子大概就是由这些不起眼的热气组成的==。

> 好吃的东西不必解释。吃完了，碗是空的，人是暖的，这就够了。

## 我的固定点法

- 牛肉面，宽面，多放香菜
- 加一个卤蛋（要溏心的）
- 辣椒油自己舀，*一勺半刚好*

## 这周想做的事

- [x] 带朋友去吃一次
- [ ] 问出汤里到底放了什么
- [ ] 拍一张老板的手

---

后来我搬走了。偶尔路过那条街，远远看见门口的蒸汽，还是会停下来。
`

export const SAMPLE_EN = `The Noodle Shop Downstairs

Eleven years, two new signs, the same broth.

The owner is up at five boiling bones. The broth, he says, should "roll until it turns white, then sit on a low flame." How long? **Depends on the weather.**

The first bowl of winter is always the best one. Fog on the window, the next table arguing about rent, an old song you can't quite hear. ==Maybe a life is mostly made of small, unremarkable steam.==

> Good food needs no explaining. The bowl is empty, you are warm, and that is enough.

## My usual

- Beef noodles, wide, extra coriander
- One braised egg (soft in the middle)
- Chilli oil, *a spoon and a half*

## This week

- [x] Take a friend there
- [ ] Find out what's really in the broth
- [ ] Photograph the owner's hands

---

I moved away later. When I pass that street I still stop when I see the steam at the door.
`

export const sampleFor = (lang: 'zh' | 'en') => (lang === 'zh' ? SAMPLE_ZH : SAMPLE_EN)
