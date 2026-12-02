import { NodeIO } from '@gltf-transform/core';
import { prune, dedup } from '@gltf-transform/functions';
const [base, out, ...anims] = process.argv.slice(2);
const io = new NodeIO();
const doc = await io.read(base);
const root = doc.getRoot(), buf = root.listBuffers()[0];
const byName = Object.fromEntries(root.listNodes().map(n => [n.getName(), n]));
for (const f of anims) {
  const src = await io.read(f);
  const name = f.split('/').pop().replace('.glb', '');
  const a = src.getRoot().listAnimations().find(a => !a.getName().startsWith('0.')) || src.getRoot().listAnimations()[0];
  const na = doc.createAnimation(name);
  const copyAcc = acc => doc.createAccessor().setType(acc.getType()).setArray(acc.getArray().slice()).setBuffer(buf).setNormalized(acc.getNormalized());
  let n = 0;
  for (const ch of a.listChannels()) {
    const tgt = byName[ch.getTargetNode()?.getName()];
    if (!tgt) continue;
    const s = ch.getSampler();
    const ns = doc.createAnimationSampler().setInput(copyAcc(s.getInput())).setOutput(copyAcc(s.getOutput())).setInterpolation(s.getInterpolation());
    na.addSampler(ns).addChannel(doc.createAnimationChannel().setTargetNode(tgt).setTargetPath(ch.getTargetPath()).setSampler(ns));
    n++;
  }
  console.log(name, n, 'channels');
}
await doc.transform(dedup(), prune({ keepAttributes: true }));
await io.write(out, doc);
