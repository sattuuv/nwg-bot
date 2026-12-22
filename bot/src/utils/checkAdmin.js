const { PermissionFlagsBits } = require('discord.js');

module.exports = (interaction) => {
    // DM interactions have no guild member; fail closed instead of throwing.
    if (!interaction?.member?.permissions || !interaction?.user) return false;
    if (interaction.member.permissions.has(PermissionFlagsBits.Administrator)) return true;
    if (process.env.OWNER_ID && interaction.user.id === process.env.OWNER_ID) return true;
    if (process.env.ADMIN_ROLE_ID && interaction.member.roles?.cache?.has(process.env.ADMIN_ROLE_ID)) return true;
    return false;
};
