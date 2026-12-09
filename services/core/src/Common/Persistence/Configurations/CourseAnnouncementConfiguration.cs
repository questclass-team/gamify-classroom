using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using QuestClass.Core.Entities;

namespace QuestClass.Core.Common.Persistence.Configurations
{
    public sealed class CourseAnnouncementConfiguration : IEntityTypeConfiguration<CourseAnnouncement>
    {
        public void Configure(EntityTypeBuilder<CourseAnnouncement> builder)
        {
            builder.ToTable(
                "course_announcements",
                tableBuilder =>
                {
                    tableBuilder.HasCheckConstraint("ck_course_announcements_title_not_blank", "btrim(title) <> ''");
                    tableBuilder.HasCheckConstraint("ck_course_announcements_body_not_blank", "btrim(body) <> ''");
                });

            builder.HasKey(announcement => announcement.Id);

            builder.Property(announcement => announcement.Id)
                .ValueGeneratedNever();

            builder.HasOne<Group>()
                .WithMany()
                .HasForeignKey(announcement => announcement.GroupId)
                .OnDelete(DeleteBehavior.Restrict);

            // Restrict: users are soft-deleted, the author row stays.
            builder.HasOne<User>()
                .WithMany()
                .HasForeignKey(announcement => announcement.AuthorId)
                .OnDelete(DeleteBehavior.Restrict);

            builder.HasIndex(announcement => new { announcement.GroupId, announcement.CreatedAt });

            builder.Property(announcement => announcement.Title)
                .HasMaxLength(CourseAnnouncement.TitleMaxLength)
                .IsRequired();

            builder.Property(announcement => announcement.Body)
                .HasMaxLength(CourseAnnouncement.BodyMaxLength)
                .IsRequired();
        }
    }
}
