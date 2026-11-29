MindVault's live ASL recognition adapts the open-source GestureSign project
(MIT license; see `LICENSE` in this folder):
https://github.com/shashank11yadav/GestureSign

The bundled classifier and vocabulary were trained using the ASL Signs
dataset, which is distributed under CC BY 4.0. Source dataset:
https://www.kaggle.com/competitions/asl-signs/data

GestureSign reports 72.1% top-1 and 85.3% top-3 accuracy on its held-out
signer test split. These are upstream evaluation results, not a guarantee for
any individual signer, camera, lighting, or sign. The model recognizes 250
isolated ASL vocabulary items; it is not a full-language translator.
