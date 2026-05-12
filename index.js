const {
    Client,
    GatewayIntentBits,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    EmbedBuilder,
    SlashCommandBuilder,
    REST,
    Routes
} = require('discord.js');

const sqlite3 = require('sqlite3').verbose();

const TOKEN = process.env.TOKEN;
const CLIENT_ID = '1503768728503058593';

const OWNER_ID = '1271802666044887154';

const client = new Client({
    intents: [GatewayIntentBits.Guilds]
});

const db = new sqlite3.Database('./duty.db');

// DATABASE
db.run(`
CREATE TABLE IF NOT EXISTS duties (
    userId TEXT PRIMARY KEY,
    username TEXT,
    totalTime INTEGER DEFAULT 0,
    startTime INTEGER DEFAULT 0,
    onDuty INTEGER DEFAULT 0
)
`);

// READY
client.once('clientReady', () => {
    console.log(`Ulogovan kao ${client.user.tag}`);
});

// FORMAT TIME
function formatTime(seconds) {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = seconds % 60;
    return `${h}h ${m}m ${s}s`;
}

// INTERACTIONS
client.on('interactionCreate', async interaction => {

    // BUTTONS
    if (interaction.isButton()) {

        const userId = interaction.user.id;
        const username = interaction.user.username;

        const now = Math.floor(Date.now() / 1000);

        // START DUTY
        if (interaction.customId === 'start_duty') {

            db.get(`SELECT * FROM duties WHERE userId = ?`, [userId], (err, row) => {

                if (!row) {
                    db.run(`
                        INSERT INTO duties (userId, username, startTime, onDuty)
                        VALUES (?, ?, ?, 1)
                    `, [userId, username, now]);
                } else {

                    if (row.onDuty === 1) {
                        return interaction.reply({
                            content: '❌ Već si na dužnosti!',
                            ephemeral: true
                        });
                    }

                    db.run(`
                        UPDATE duties
                        SET startTime = ?, onDuty = 1, username = ?
                        WHERE userId = ?
                    `, [now, username, userId]);
                }

                const embed = new EmbedBuilder()
                    .setColor(0x00ff00)
                    .setTitle('🟢 ULAZAK NA DUŽNOST')
                    .setDescription(`**${username}** je ušao na dužnost.\n⏱️ Početak smjene.`);

                interaction.reply({ embeds: [embed] });
            });
        }

        // END DUTY
        if (interaction.customId === 'end_duty') {

            db.get(`SELECT * FROM duties WHERE userId = ?`, [userId], (err, row) => {

                if (!row || row.onDuty === 0) {
                    return interaction.reply({
                        content: '❌ Nisi na dužnosti!',
                        ephemeral: true
                    });
                }

                const session = now - row.startTime;
                const newTotal = row.totalTime + session;

                db.run(`
                    UPDATE duties
                    SET totalTime = ?, onDuty = 0
                    WHERE userId = ?
                `, [newTotal, userId]);

                const embed = new EmbedBuilder()
                    .setColor(0xff0000)
                    .setTitle('🔴 IZLAZAK SA DUŽNOSTI')
                    .setDescription(
                        `**${username}** je izašao sa dužnosti.\n` +
                        `⏱️ Vrijeme: ${formatTime(session)}`
                    );

                interaction.reply({ embeds: [embed] });
            });
        }
    }

    // SLASH COMMANDS
    if (interaction.isChatInputCommand()) {

        // /poruka
        if (interaction.commandName === 'poruka') {

            if (interaction.user.id !== OWNER_ID) {
                return interaction.reply({
                    content: '❌ Nemaš permisiju.',
                    ephemeral: true
                });
            }

            const row = new ActionRowBuilder().addComponents(
                new ButtonBuilder()
                    .setCustomId('start_duty')
                    .setLabel('Uđi na dužnost')
                    .setStyle(ButtonStyle.Success),

                new ButtonBuilder()
                    .setCustomId('end_duty')
                    .setLabel('Izađi sa dužnosti')
                    .setStyle(ButtonStyle.Danger)
            );

            const embed = new EmbedBuilder()
                .setColor(0x3498db)
                .setTitle('👮 SISTEM DUŽNOSTI')
                .setDescription('Klikni dugme ispod da započneš ili završiš dužnost.');

            return interaction.reply({
                embeds: [embed],
                components: [row]
            });
        }

        // /scoreboard
        if (interaction.commandName === 'scoreboard') {

            db.all(`
                SELECT * FROM duties
                ORDER BY totalTime DESC
                LIMIT 10
            `, [], (err, rows) => {

                if (err) {
                    return interaction.reply({
                        content: '❌ Greška u bazi.',
                        ephemeral: true
                    });
                }

                let desc = '';

                if (rows && rows.length > 0) {
                    rows.forEach((r, i) => {
                        desc += `#${i + 1} - ${r.username} • ${formatTime(r.totalTime)}\n`;
                    });
                } else {
                    desc = 'Nema podataka.';
                }

                const embed = new EmbedBuilder()
                    .setColor(0xFFD700)
                    .setTitle('🏆 TOP 10 AKTIVNIH')
                    .setDescription(desc);

                return interaction.reply({ embeds: [embed] });
            });
        }
    }
});

// REGISTER COMMANDS
const commands = [
    new SlashCommandBuilder()
        .setName('poruka')
        .setDescription('Duty panel'),

    new SlashCommandBuilder()
        .setName('scoreboard')
        .setDescription('Top 10 igrača')
].map(c => c.toJSON());

const rest = new REST({ version: '10' }).setToken(TOKEN);

(async () => {
    try {
        await rest.put(
            Routes.applicationCommands(CLIENT_ID),
            { body: commands }
        );

        console.log('Slash komande registrovane.');
    } catch (err) {
        console.error(err);
    }
})();

client.login(TOKEN);