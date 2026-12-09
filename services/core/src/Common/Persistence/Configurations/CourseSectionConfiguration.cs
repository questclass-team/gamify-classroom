using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using QuestClass.Core.Entities;

namespace QuestClass.Core.Common.Persistence.Configurations
{
    public sealed class CourseSectionConfiguration : IEntityTypeConfiguration<CourseSection>
    {
        public void Configure(EntityTypeBuilder<CourseSection> builder)
        {
            builder.ToTable(
                "course_sections",
                tableBuilder =>
                {
                    tableBuilder.HasCheckConstraint("ck_course_sections_title_not_blank", "btrim(title) <> ''");
                });

            builder.HasKey(section => section.Id);

            builder.Property(section => section.Id)
                .ValueGeneratedNever();

            // A section belongs to the group, so it exists before the course details are first saved.
            builder.HasOne<Group>()
                .WithMany()
                .HasForeignKey(section => section.GroupId)
                .OnDelete(DeleteBehavior.Restrict);

            builder.HasIndex(section => new { section.GroupId, section.Position });

            builder.Property(section => section.Title)
                .HasMaxLength(CourseSection.TitleMaxLength)
                .IsRequired();

            builder.Property(section => section.Summary)
                .HasMaxLength(CourseSection.SummaryMaxLength)
                .IsRequired();
        }
    }
}
