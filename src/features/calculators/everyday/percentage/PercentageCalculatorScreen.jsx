import React, { useRef, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { useDispatch } from 'react-redux';
import { ArrowLeft } from 'lucide-react-native';
import ScreenContainer from '../../../../components/containers/ScreenContainer';
import AppHeader from '../../../../components/navigation/AppHeader';
import MoneyInput from '../../../../components/forms/MoneyInput';
import PercentageInput from '../../../../components/forms/PercentageInput';
import SelectField from '../../../../components/forms/SelectField';
import CalculatorInputSection from '../../../../components/calculator/CalculatorInputSection';
import CalculatorResultSection from '../../../../components/calculator/CalculatorResultSection';
import CalculatorActionBar from '../../../../components/calculator/CalculatorActionBar';
import StaleResultBanner from '../../../../components/calculator/StaleResultBanner';
import SaveModal from '../../../../components/modals/SaveModal';

import {
  usePercentageCalculator,
  PERCENTAGE_MODE_OPTIONS,
} from './hooks/usePercentageCalculator';
import PercentageResultCard from './components/PercentageResultCard';

import { createCalculationSnapshot } from '../../../saved/types/savedTypes';
import { restoreSavedCalculationInputs } from '../../../saved/utils/calculationRestoreAdapters';
import { addSavedCalculation, updateSavedCalculation } from '../../../../store/slices/savedCalculationsSlice';
import useInterstitialAd from '../../../../hooks/useInterstitialAd';
import AdPlacement from '../../../../components/ads/AdPlacement';
import { AD_PLACEMENTS } from '../../../../services/ads/adPlacementConstants';
import AppAlert from '../../../../services/appAlert';

export const PercentageCalculatorScreen = ({ route, navigation }) => {
  const dispatch = useDispatch();
  const scrollViewRef = useRef(null);
  const resultsYRef = useRef(0);
  const [saveModalVisible, setSaveModalVisible] = useState(false);

  const { handleBackWithAd } = useInterstitialAd({
    screen: 'calculators',
  });

  const restoredInputs = route?.params?.savedCalculation
    ? restoreSavedCalculationInputs(route.params.savedCalculation)
    : {};

  const {
    mode,
    handleModeChange,
    percentage,
    setPercentage,
    totalValue,
    setTotalValue,
    oldValue,
    setOldValue,
    newValue,
    setNewValue,
    valA,
    setValA,
    valB,
    setValB,
    editingSavedCalculationId,
    savedTitle,
    fieldErrors,
    result,
    isCalculated,
    isResultStale,
    handleCalculate,
    handleReset,
  } = usePercentageCalculator(restoredInputs);

  const onCalculatePress = () => {
    const success = handleCalculate();
    if (success) {
      setTimeout(() => {
        scrollViewRef.current?.scrollTo({
          y: resultsYRef.current > 0 ? Math.max(resultsYRef.current - 12, 0) : 280,
          animated: true,
        });
      }, 60);
    }
  };

  const onSaveConfirm = ({ title, saveMode }) => {
    setSaveModalVisible(false);
    if (saveMode === 'update' && editingSavedCalculationId) {
      dispatch(
        updateSavedCalculation({
          id: editingSavedCalculationId,
          title,
          inputs: { mode, percentage, totalValue, oldValue, newValue, valA, valB },
          result,
        }),
      );
      AppAlert.success('Saved', 'Calculation updated successfully!');
    } else {
      const snapshot = createCalculationSnapshot({
        calculatorId: 'percentage',
        title,
        inputs: { mode, percentage, totalValue, oldValue, newValue, valA, valB },
        result,
      });
      dispatch(addSavedCalculation(snapshot));
      AppAlert.success('Saved', 'Calculation saved successfully!');
    }
  };

  const renderHeader = () => (
    <AppHeader
      title="Percentage Calculator"
      subtitle="Percentage Of, Change & Relative Difference"
      leftAction={{
        icon: ArrowLeft,
        onPress: handleBackWithAd,
        accessibilityLabel: 'Go back',
      }}
    />
  );

  return (
    <ScreenContainer
      bottomAd
      scrollable
      scrollViewRef={scrollViewRef}
      header={renderHeader()}
      useSafeAreaTop={false}
      useSafeAreaBottom={false}
      style={styles.container}
    >
      <CalculatorInputSection
        title="Percentage Calculation Type"
        subtitle="Select calculation mode and enter required values"
      >
        <SelectField
          label="Calculation Type"
          value={mode}
          options={PERCENTAGE_MODE_OPTIONS}
          onValueChange={handleModeChange}
        />

        {mode === 'percentage-of' && (
          <>
            <PercentageInput
              label="Percentage Rate (% p.a.)"
              value={percentage}
              onChangeText={setPercentage}
              error={fieldErrors.percentage}
            />

            <MoneyInput
              label="Amount / Total Value"
              value={totalValue}
              onChangeText={setTotalValue}
              error={fieldErrors.value}
            />
          </>
        )}

        {mode === 'percentage-change' && (
          <>
            <MoneyInput
              label="Original Value (Old)"
              value={oldValue}
              onChangeText={setOldValue}
              error={fieldErrors.oldValue}
            />

            <MoneyInput
              label="New Value"
              value={newValue}
              onChangeText={setNewValue}
              error={fieldErrors.newValue}
            />
          </>
        )}

        {mode === 'percentage-difference' && (
          <>
            <MoneyInput
              label="First Value (Value A)"
              value={valA}
              onChangeText={setValA}
              error={fieldErrors.valA}
            />

            <MoneyInput
              label="Second Value (Value B)"
              value={valB}
              onChangeText={setValB}
              error={fieldErrors.valB}
            />
          </>
        )}

        <CalculatorActionBar
          primaryTitle="Calculate %"
          onPrimaryPress={onCalculatePress}
          secondaryTitle="Reset"
          onSecondaryPress={handleReset}
          onSavePress={() => setSaveModalVisible(true)}
          isSaveDisabled={!isCalculated || isResultStale}
        />
      </CalculatorInputSection>

      {isCalculated && result && (
        <View
          onLayout={(e) => {
            resultsYRef.current = e.nativeEvent.layout.y;
          }}
        >
          <CalculatorResultSection title="Percentage Result">
            {isResultStale && <StaleResultBanner style={styles.cardMargin} />}

            <PercentageResultCard result={result} style={styles.cardMargin} />

            <AdPlacement
              screen="calculators"
              placementId={AD_PLACEMENTS.CALCULATOR_NATIVE}
              adType="native"
              style={styles.cardMargin}
            />
          </CalculatorResultSection>
        </View>
      )}

      <SaveModal
        visible={saveModalVisible}
        defaultTitle="Percentage Calculator"
        isEditing={Boolean(editingSavedCalculationId)}
        existingTitle={savedTitle}
        onClose={() => setSaveModalVisible(false)}
        onSave={onSaveConfirm}
      />

      <View style={styles.bottomSpacer} />
    </ScreenContainer>
  );
};

const styles = StyleSheet.create({
  container: {
    paddingBottom: 24,
  },
  cardMargin: {
    marginBottom: 16,
  },
  bottomSpacer: {
    height: 32,
  },
});

export default PercentageCalculatorScreen;
