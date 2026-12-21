using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using QuestClass.Core.Entities;

namespace QuestClass.Core.Common.Persistence.Configurations
{
    public sealed class AuditEventConfiguration : IEntityTypeConfiguration<AuditEvent>
    {
        public void Configure(EntityTypeBuilder<AuditEvent> builder)
        {
            var types = string.Join(", ", AuditEventTypes.All.Select(type => $"'{type}'"));

            builder.ToTable(
                "audit_events",
                tableBuilder =>
                {
                    tableBuilder.HasCheckConstraint("ck_audit_events_type", $"type IN ({types})");

                    // Only a failed login happens without anybody signed in.
                    tableBuilder.HasCheckConstraint(
                        "ck_audit_events_actor",
                        $"(actor_id IS NULL) = (type = '{AuditEventTypes.LoginFailed}')");
                    tableBuilder.HasCheckConstraint(
                        "ck_audit_events_details_object",
                        "jsonb_typeof(details) = 'object'");
                });

            builder.HasKey(auditEvent => auditEvent.Id);

            builder.Property(auditEvent => auditEvent.Id)
                .ValueGeneratedNever();

            builder.Property(auditEvent => auditEvent.Type)
                .HasMaxLength(AuditEvent.TypeMaxLength)
                .IsRequired();

            builder.Property(auditEvent => auditEvent.TargetType)
                .HasMaxLength(AuditEvent.TargetTypeMaxLength);

            builder.Property(auditEvent => auditEvent.TargetId)
                .HasMaxLength(AuditEvent.TargetIdMaxLength);

            builder.Property(auditEvent => auditEvent.TargetLabel)
                .HasMaxLength(AuditEvent.TargetLabelMaxLength);

            builder.Property(auditEvent => auditEvent.Details)
                .HasColumnType("jsonb")
                .IsRequired();

            // Restrict: users are soft-deleted, so what they did stays in the log.
            builder.HasOne<User>()
                .WithMany()
                .HasForeignKey(auditEvent => auditEvent.ActorId)
                .OnDelete(DeleteBehavior.Restrict);

            // The log is read newest first, filtered by time, type or actor.
            builder.HasIndex(auditEvent => new { auditEvent.At, auditEvent.Id });
            builder.HasIndex(auditEvent => new { auditEvent.Type, auditEvent.At });
            builder.HasIndex(auditEvent => new { auditEvent.ActorId, auditEvent.At });
        }
    }
}
