using QuestClass.Core.Features.Assignments.GradeSubmission;
using QuestClass.Core.Features.Assignments.SubmitWork;
using Shouldly;

namespace QuestClass.Core.UnitTests.Features.Assignments
{
    public sealed class GradeSubmissionValidatorTests
    {
        private readonly GradeSubmissionValidator _validator = new();

        [Theory]
        [InlineData(0, null)]
        [InlineData(10, "")]
        [InlineData(1000, "Dobrze.")]
        public void Validate_WholePointsAndAShortComment_ShouldPass(int points, string? feedback)
        {
            _validator.Validate(new GradeSubmissionRequest(points, feedback)).IsValid.ShouldBeTrue();
        }

        [Theory]
        [InlineData(null)]
        [InlineData(-1.0)]
        [InlineData(8.5)]
        public void Validate_PointsThatAreNotAWholeNumberFrom0_ShouldFailUnderPoints(double? points)
        {
            var failure = _validator.Validate(new GradeSubmissionRequest((decimal?)points, null)).Errors.ShouldHaveSingleItem();

            (failure.PropertyName, failure.ErrorMessage).ShouldBe(("Points", GradeSubmissionValidator.PointsMessage));
        }

        [Fact]
        public void Validate_CommentOver2000CharactersAfterTrimming_ShouldFailUnderFeedback()
        {
            var tooLong = new GradeSubmissionRequest(5, new string('x', 2001));
            var paddedButShort = new GradeSubmissionRequest(5, $"  {new string('x', 2000)}  ");

            _validator.Validate(tooLong).Errors.ShouldHaveSingleItem().PropertyName.ShouldBe("Feedback");
            _validator.Validate(paddedButShort).IsValid.ShouldBeTrue();
        }

        [Fact]
        public void SubmitWork_AnswerOver20000Characters_ShouldFailUnderText()
        {
            var validator = new SubmitWorkValidator();

            validator.Validate(new SubmitWorkRequest { Text = new string('x', 20_001) })
                .Errors.ShouldHaveSingleItem().PropertyName.ShouldBe("Text");
            validator.Validate(new SubmitWorkRequest { Text = new string('x', 20_000) }).IsValid.ShouldBeTrue();
            validator.Validate(new SubmitWorkRequest()).IsValid.ShouldBeTrue();
        }
    }
}
