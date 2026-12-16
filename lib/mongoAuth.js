/*
 * ZACKIRA AI - Modern WhatsApp Bot
 * (c) 2026 ZACK.
 * LICENCE : NCL
 *
 * Contact : +62 896-0686-0329
 * GitHub  : https://github.com/zackdev17
 *
 * Do not sell, monetize, or re-upload this script to other sites or repositories without explicit permission from ZACK.
 *
 * You may modify or share this script as long as you keep this header intact, do not alter the watermark, and credit ZACK as the original author and developer.
 *
 * Please don't remove or change the watermark.
 */

const { BufferJSON, initAuthCreds, proto } = require('@whiskeysockets/baileys');

let clientPromise = null;

async function getDb(uri) {
    if (!clientPromise) {
        const { MongoClient } = require('mongodb');
        const client = new MongoClient(uri, { serverSelectionTimeoutMS: 15000 });
        clientPromise = client.connect().catch((e) => {
            clientPromise = null;
            throw e;
        });
    }
    const client = await clientPromise;
    return client.db(process.env.MONGODB_DB || 'zackira');
}

async function getCollection(uri) {
    return (await getDb(uri)).collection(process.env.MONGODB_COLLECTION || 'wa_session');
}

async function useMongoAuthState(collection) {
    const write = (data, id) =>
        collection.replaceOne({ _id: id }, { data: JSON.stringify(data, BufferJSON.replacer) }, { upsert: true });
    const remove = (id) => collection.deleteOne({ _id: id });
    const read = async (id) => {
        const doc = await collection.findOne({ _id: id });
        return doc ? JSON.parse(doc.data, BufferJSON.reviver) : null;
    };

    const creds = (await read('creds')) || initAuthCreds();
    let queue = Promise.resolve();

    return {
        state: {
            creds,
            keys: {
                get: async (type, ids) => {
                    const data = {};
                    await Promise.all(
                        ids.map(async (id) => {
                            let value = await read(`${type}-${id}`);
                            if (type === 'app-state-sync-key' && value) {
                                value = proto.Message.AppStateSyncKeyData.fromObject(value);
                            }
                            data[id] = value;
                        })
                    );
                    return data;
                },
                set: async (data) => {
                    const tasks = [];
                    for (const category of Object.keys(data)) {
                        for (const id of Object.keys(data[category])) {
                            const value = data[category][id];
                            const name = `${category}-${id}`;
                            tasks.push(value ? write(value, name) : remove(name));
                        }
                    }
                    await Promise.all(tasks);
                },
            },
        },
        saveCreds: () => {
            queue = queue.then(() => write(creds, 'creds')).catch((e) => console.log('[MONGO] gagal menyimpan creds:', e.message));
            return queue;
        },
        flush: () => queue,
        clear: () => collection.deleteMany({}),
    };
}

module.exports = { useMongoAuthState, getCollection, getDb };
