const mongoose = require('mongoose');

async function main() {
  await mongoose.connect(process.env.MONGODB_URI || 'mongodb+srv://aitools:AITOOL4NEXTgenZ@ai-tools-cluster.ictexnm.mongodb.net/rag-db?appName=ai-tools-cluster');
  const conv = await mongoose.connection.collection('conversations').findOne(
    { _id: new mongoose.Types.ObjectId('6a8c2f89799ba91086c6d1ca') },
    { projection: { messages: { $slice: -2 } } }
  );
  const last = conv.messages[conv.messages.length - 1];
  console.log(JSON.stringify({
    role: last.role,
    contentLength: last.content.length,
    contentStart: last.content.slice(0, 80),
  }, null, 2));
  await mongoose.disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
