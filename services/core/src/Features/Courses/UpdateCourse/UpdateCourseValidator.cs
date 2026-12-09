using FluentValidation;
using QuestClass.Core.Entities;

namespace QuestClass.Core.Features.Courses.UpdateCourse
{
    /// <summary>
    /// The term and the breaks are reported as <c>errors.Term</c> and <c>errors.Breaks</c>, the fields of the course
    /// form (<c>frontend/src/pages/course/courseForm.ts</c>).
    /// </summary>
    public sealed class UpdateCourseValidator : AbstractValidator<UpdateCourseRequest>
    {
        public UpdateCourseValidator()
        {
            RuleFor(request => request.About)
                .Cascade(CascadeMode.Stop)
                .NotNull()
                .WithMessage("Send the description (\"\" for none).")
                .Must(about => about!.Trim().Length <= Course.AboutMaxLength)
                .WithMessage($"The description must not exceed {Course.AboutMaxLength} characters.");

            RuleFor(request => request.Code)
                .Cascade(CascadeMode.Stop)
                .NotNull()
                .WithMessage("Send the course code (\"\" for none).")
                .Must(code => code!.Trim().Length <= Course.CodeMaxLength)
                .WithMessage($"The course code must not exceed {Course.CodeMaxLength} characters.");

            RuleFor(request => request).Custom((request, context) =>
            {
                if ((request.StartsOn is null) != (request.EndsOn is null))
                {
                    context.AddFailure("Term", "Set both dates of the term or none.");
                }
                else if (request.EndsOn < request.StartsOn)
                {
                    context.AddFailure("Term", "The term cannot end before it starts.");
                }

                var breaksError = CheckBreaks(request);

                if (breaksError is not null)
                {
                    context.AddFailure("Breaks", breaksError);
                }
            });
        }

        private static string? CheckBreaks(UpdateCourseRequest request)
        {
            if (request.Breaks is null)
            {
                return "Send the breaks ([] for none).";
            }

            if (request.Breaks.Count == 0)
            {
                return null;
            }

            if (request.Breaks.Count > Course.BreaksMax)
            {
                return $"A course can have at most {Course.BreaksMax} breaks.";
            }

            if (request.StartsOn is not { } termStart || request.EndsOn is not { } termEnd)
            {
                return "Breaks need the dates of the term.";
            }

            for (var index = 0; index < request.Breaks.Count; index++)
            {
                var item = request.Breaks[index];
                var which = $"Break {index + 1}";

                if (item is null || item.StartsOn is not { } startsOn || item.EndsOn is not { } endsOn)
                {
                    return $"{which}: set both dates.";
                }

                if (endsOn < startsOn)
                {
                    return $"{which} cannot end before it starts.";
                }

                if (startsOn < termStart || endsOn > termEnd)
                {
                    return $"{which} must lie inside the term.";
                }

                if ((item.Label ?? string.Empty).Trim().Length > CourseBreak.LabelMaxLength)
                {
                    return $"{which}: the name must not exceed {CourseBreak.LabelMaxLength} characters.";
                }
            }

            return null;
        }
    }
}
