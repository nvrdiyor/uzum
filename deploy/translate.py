"""Local English to Uzbek inference. Run in /opt/savdoiq-translate, without network access."""
import sys

import ctranslate2
import sentencepiece


def main():
    text = sys.stdin.read(800).strip()
    if not text:
        return
    tokenizer = sentencepiece.SentencePieceProcessor(model_file="model.en-uz.spm")
    model = ctranslate2.Translator("model", device="cpu", compute_type="int8", intra_threads=2)
    result = model.translate_batch(
        [tokenizer.encode(text, out_type=str)], beam_size=4, max_decoding_length=160
    )[0]
    if len(result.hypotheses[0]) < 160:
        print(tokenizer.decode(result.hypotheses[0]))


if __name__ == "__main__":
    main()
