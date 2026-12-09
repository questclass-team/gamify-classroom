using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using QuestClass.Core.Entities;

namespace QuestClass.Core.Common.Persistence.Configurations
{
    public sealed class CourseConfiguration : IEntityTypeConfiguration<Course>
    {
        public void Configure(EntityTypeBuilder<Course> builder)
        {
            builder.ToTable(
                "courses",
                tableBuilder =>
                {
                    tableBuilder.HasCheckConstraint(
                        "ck_courses_term",
                        "(starts_on IS NULL) = (ends_on IS NULL) AND (ends_on IS NULL OR ends_on >= starts_on)");
                });

            // One course per group: the group id is the key.
            builder.HasKey(course => course.GroupId);

            builder.Property(course => course.GroupId)
                .ValueGeneratedNever();

            // Restrict: groups are soft-deleted, a group row is never removed while it has a course.
            builder.HasOne<Group>()
                .WithOne()
                .HasForeignKey<Course>(course => course.GroupId)
                .OnDelete(DeleteBehavior.Restrict);

            builder.Property(course => course.About)
                .HasMaxLength(Course.AboutMaxLength)
                .IsRequired();

            builder.Property(course => course.Code)
                .HasMaxLength(Course.CodeMaxLength)
                .IsRequired();

            // At most ten small items that are always read with the course: one jsonb column.
            builder.OwnsMany(
                course => course.Breaks,
                breaks =>
                {
                    breaks.ToJson("breaks");
                    breaks.Property(item => item.Label).HasMaxLength(CourseBreak.LabelMaxLength);
                });
        }
    }
}
