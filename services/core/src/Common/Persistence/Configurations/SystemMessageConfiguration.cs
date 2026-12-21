using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using QuestClass.Core.Entities;

namespace QuestClass.Core.Common.Persistence.Configurations
{
    public sealed class SystemMessageConfiguration : IEntityTypeConfiguration<SystemMessage>
    {
        public void Configure(EntityTypeBuilder<SystemMessage> builder)
        {
            var levels = string.Join(", ", SystemMessageLevels.All.Select(level => $"'{level}'"));

            builder.ToTable(
                "system_messages",
                tableBuilder =>
                {
                    // One message at a time: the table holds at most this one row.
                    tableBuilder.HasCheckConstraint(
                        "ck_system_messages_single_row",
                        $"id = {SystemMessage.SingletonId}");
                    tableBuilder.HasCheckConstraint("ck_system_messages_level", $"level IN ({levels})");
                    tableBuilder.HasCheckConstraint("ck_system_messages_text_not_blank", "btrim(text) <> ''");
                });

            builder.HasKey(message => message.Id);

            builder.Property(message => message.Id)
                .ValueGeneratedNever();

            builder.Property(message => message.Text)
                .HasMaxLength(SystemMessage.TextMaxLength)
                .IsRequired();

            builder.Property(message => message.Level)
                .HasMaxLength(SystemMessage.LevelMaxLength)
                .IsRequired();

            builder.HasOne<User>()
                .WithMany()
                .HasForeignKey(message => message.UpdatedById)
                .OnDelete(DeleteBehavior.Restrict);
        }
    }
}
