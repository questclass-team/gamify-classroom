using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using QuestClass.Core.Entities;

namespace QuestClass.Core.Common.Persistence.Configurations
{
    public sealed class NoteConfiguration : IEntityTypeConfiguration<Note>
    {
        public void Configure(EntityTypeBuilder<Note> builder)
        {
            builder.ToTable(
                "notes",
                tableBuilder =>
                {
                    tableBuilder.HasCheckConstraint("ck_notes_text_not_blank", "btrim(text) <> ''");
                    tableBuilder.HasCheckConstraint("ck_notes_time_needs_date", "time IS NULL OR date IS NOT NULL");
                    tableBuilder.HasCheckConstraint(
                        "ck_notes_activity_needs_group",
                        "activity_id IS NULL OR group_id IS NOT NULL");
                });

            builder.HasKey(note => note.Id);

            builder.Property(note => note.Id)
                .ValueGeneratedNever();

            builder.Property(note => note.Text)
                .HasMaxLength(Note.TextMaxLength)
                .IsRequired();

            builder.Property(note => note.Color)
                .HasMaxLength(Note.ColorMaxLength)
                .IsRequired();

            // Restrict: users and groups are soft-deleted, their rows stay.
            builder.HasOne<User>()
                .WithMany()
                .HasForeignKey(note => note.OwnerId)
                .OnDelete(DeleteBehavior.Restrict);

            builder.HasOne<Group>()
                .WithMany()
                .HasForeignKey(note => note.GroupId)
                .OnDelete(DeleteBehavior.Restrict);

            // Activities are really deleted: the note stays with its course.
            builder.HasOne<CourseActivity>()
                .WithMany()
                .HasForeignKey(note => note.ActivityId)
                .OnDelete(DeleteBehavior.SetNull);

            builder.HasIndex(note => new { note.OwnerId, note.CreatedAt });
        }
    }
}
