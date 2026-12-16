using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using QuestClass.Core.Entities;

namespace QuestClass.Core.Common.Persistence.Configurations
{
    public sealed class CourseActivityConfiguration : IEntityTypeConfiguration<CourseActivity>
    {
        public void Configure(EntityTypeBuilder<CourseActivity> builder)
        {
            builder.ToTable(
                "course_activities",
                tableBuilder =>
                {
                    tableBuilder.HasCheckConstraint("ck_course_activities_title_not_blank", "btrim(title) <> ''");
                    tableBuilder.HasCheckConstraint(
                        "ck_course_activities_kind",
                        $"kind IN ('{ActivityKinds.Page}', '{ActivityKinds.Link}', '{ActivityKinds.File}', " +
                        $"'{ActivityKinds.Meeting}', '{ActivityKinds.Assignment}', '{ActivityKinds.Quiz}')");
                    tableBuilder.HasCheckConstraint(
                        "ck_course_activities_file",
                        $"(kind = '{ActivityKinds.File}') = (file_key IS NOT NULL)");
                    tableBuilder.HasCheckConstraint(
                        "ck_course_activities_assignment",
                        $"kind <> '{ActivityKinds.Assignment}' OR " +
                        "(due_at IS NOT NULL AND late_allowed IS NOT NULL AND " +
                        $"max_points BETWEEN 1 AND {CourseActivity.AssignmentMaxPoints})");
                    tableBuilder.HasCheckConstraint(
                        "ck_course_activities_meeting_end",
                        "ends_at IS NULL OR (starts_at IS NOT NULL AND ends_at >= starts_at)");
                });

            builder.HasKey(activity => activity.Id);

            builder.Property(activity => activity.Id)
                .ValueGeneratedNever();

            // Deleting a section deletes its activities.
            builder.HasOne<CourseSection>()
                .WithMany()
                .HasForeignKey(activity => activity.SectionId)
                .OnDelete(DeleteBehavior.Cascade);

            builder.HasIndex(activity => new { activity.SectionId, activity.Position });

            builder.Property(activity => activity.Kind)
                .HasMaxLength(16)
                .IsRequired();

            builder.Property(activity => activity.Title)
                .HasMaxLength(CourseActivity.TitleMaxLength)
                .IsRequired();

            builder.Property(activity => activity.Summary)
                .HasMaxLength(CourseActivity.SummaryMaxLength)
                .IsRequired();

            builder.Property(activity => activity.Body)
                .HasMaxLength(CourseActivity.BodyMaxLength);

            builder.Property(activity => activity.Url)
                .HasMaxLength(CourseActivity.UrlMaxLength);

            builder.Property(activity => activity.Place)
                .HasMaxLength(CourseActivity.PlaceMaxLength);

            builder.Property(activity => activity.FileKey)
                .HasMaxLength(64);

            builder.Property(activity => activity.FileName)
                .HasMaxLength(CourseActivity.FileNameMaxLength);

            builder.Property(activity => activity.FileContentType)
                .HasMaxLength(100);

            // The course shows a quiz's rules with the activity.
            builder.Navigation(activity => activity.Quiz)
                .AutoInclude();
        }
    }
}
