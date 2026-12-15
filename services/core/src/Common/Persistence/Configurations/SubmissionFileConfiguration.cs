using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using QuestClass.Core.Entities;

namespace QuestClass.Core.Common.Persistence.Configurations
{
    public sealed class SubmissionFileConfiguration : IEntityTypeConfiguration<SubmissionFile>
    {
        public void Configure(EntityTypeBuilder<SubmissionFile> builder)
        {
            builder.ToTable("assignment_submission_files");

            builder.HasKey(file => file.Id);

            builder.Property(file => file.Id)
                .ValueGeneratedNever();

            builder.HasIndex(file => new { file.ActivityId, file.StudentId, file.AddedAt });

            builder.Property(file => file.Key)
                .HasMaxLength(64)
                .IsRequired();

            builder.Property(file => file.Name)
                .HasMaxLength(CourseActivity.FileNameMaxLength)
                .IsRequired();

            builder.Property(file => file.ContentType)
                .HasMaxLength(100)
                .IsRequired();
        }
    }
}
