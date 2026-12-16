module.exports = {
    name: 'halo',
    aliases: ['hai'],
    category: 'umum',
    description: 'Contoh plugin',
    async execute({ zack, jid, args }) {
        await zack.sendMessage(jid, { text: `Halo ${args.join(' ') || 'kamu'}!` });
    },
};
