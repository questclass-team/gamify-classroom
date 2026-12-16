using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using QuestClass.Core.Entities;

namespace QuestClass.Core.Common.Persistence.Configurations
{
    public sealed class QuizQuestionConfiguration : IEntityTypeConfiguration<QuizQuestion>
    {
        public void Configure(EntityTypeBuilder<QuizQuestion> builder)
        {
            builder.ToTable(
                "quiz_questions",
                tableBuilder =>
                {
                    tableBuilder.HasCheckConstraint("ck_quiz_questions_prompt_not_blank", "btrim(prompt) <> ''");
                    tableBuilder.HasCheckConstraint(
                        "ck_quiz_questions_type",
                        $"type IN ('{QuestionTypes.Single}', '{QuestionTypes.Multiple}')");
                    tableBuilder.HasCheckConstraint(
                        "ck_quiz_questions_points",
                        "points BETWEEN 0.5 AND 100 AND points * 2 = trunc(points * 2)");
                });

            builder.HasKey(question => question.Id);

            builder.Property(question => question.Id)
                .ValueGeneratedNever();

            builder.HasOne<Quiz>()
                .WithMany()
                .HasForeignKey(question => question.ActivityId)
                .OnDelete(DeleteBehavior.Cascade);

            builder.HasIndex(question => new { question.ActivityId, question.Position });

            builder.Property(question => question.Type)
                .HasMaxLength(16)
                .IsRequired();

            builder.Property(question => question.Prompt)
                .HasMaxLength(QuizQuestion.PromptMaxLength)
                .IsRequired();

            builder.Property(question => question.Points)
                .HasPrecision(4, 1);

            // At most ten small items that are always read with the question: one jsonb column.
            builder.OwnsMany(
                question => question.Options,
                options =>
                {
                    options.ToJson("options");
                    options.Property(option => option.Text).HasMaxLength(QuizOption.TextMaxLength);
                });
        }
    }
}
